import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ClockBatch,
  ClockImportResult,
  CloseStaffMonth,
  CreatedResponse,
  CreateStaffBadge,
  CreateStaffClockIn,
  CreateStaffRestRequest,
  CreateStaffSchedule,
  DecideStaffRestRequest,
  ImportClockFile,
  StaffAttendanceMonth,
  StaffAttendanceOverview,
  StaffBadge,
  StaffClockIn,
  StaffRestRequest,
  StaffSchedule,
} from '@registro/contracts';
import {
  calendarClosures,
  hourBankEntries,
  memberships,
  staffAbsences,
  staffAttendanceClosings,
  staffBadges,
  staffClockIns,
  staffRestRequests,
  staffSchedules,
  type TenantTransaction,
  users,
} from '@registro/db';
import {
  attendanceDay,
  attendanceTotals,
  type ClockFileError,
  type ClockSource,
  checkClockIn,
  checkMonthClosing,
  checkRestRequest,
  checkScheduleBlock,
  daysOfMonth,
  hourBankBalance,
  lastDayOfMonth,
  newId,
  parseClockFile,
  rolesWith,
  type ScheduleKind,
  type StaffAttendancePolicy,
  type StaffDeciderPolicy,
  type StaffRequestDeciderRole,
  scheduleOn,
  staffRequestDecider,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { requireAnyRole, STAFF_ADMIN_ROLES, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { rolesBetween } from '../principal-delegations/in-force';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  requireNotOwnRecord,
  selfRecordingAllowed,
  staffAttendancePolicyOf,
  staffDeciderPolicyOf,
} from '../school-settings/criteria';
import { decisionGroundOf } from '../staff-requests/decider';

const SCHEDULE_REFUSALS = {
  ends_before_start: 'L’orario deve finire dopo l’inizio.',
  ends_before_valid: 'La fine della validità viene prima dell’inizio.',
  overlaps: 'Si sovrappone a un altro turno o rientro della persona nello stesso giorno.',
} as const;

const SOURCE_LABELS: Record<ClockSource, string> = {
  sheet: 'dal foglio firme',
  device: 'dal file del rilevatore',
  api: 'dall’API del rilevatore',
  manual: 'a mano',
};

const FILE_ERRORS: Record<ClockFileError['reason'], string> = {
  bad_date: 'Data non valida.',
  bad_time: 'Ora non valida.',
  bad_direction: 'Verso non riconosciuto: usa E (entrata) o U (uscita).',
  bad_badge: 'Codice del badge non valido.',
  too_few_fields: 'Mancano dei campi: badge, data, ora, verso.',
};

const hhmm = (t: string) => t.slice(0, 5);
const monthName = (month: string) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('it-IT', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

/**
 * Presenze del personale (PERS-13): the DSGA sets each person's service timetable; clock-ins come
 * from the paper sheet, the reader's file or API, or by hand with a reason, as the school chose;
 * the register computes lateness and overtime, and the closing of a month writes them in the hour
 * bank. The person sees their month at the personnel desk and asks for rest from the credit.
 */
@Injectable()
export class StaffAttendanceService {
  constructor(private readonly actions: SchoolActions) {}

  // --- Service timetable -------------------------------------------------------------------

  schedules(ctx: SchoolContext, userId: string): Promise<StaffSchedule[]> {
    if (userId !== ctx.userId) requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(staffSchedules)
        .where(eq(staffSchedules.userId, userId))
        .orderBy(asc(staffSchedules.weekday), asc(staffSchedules.startsAt));
      return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        weekday: r.weekday,
        kind: r.kind,
        startsAt: hhmm(r.startsAt),
        endsAt: hhmm(r.endsAt),
        validFrom: r.validFrom,
        validTo: r.validTo,
        note: r.note,
        cancellation: cancellationOf(r),
      }));
    });
  }

  createSchedule(ctx: SchoolContext, input: CreateStaffSchedule): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffSchedule');
    return this.actions.write(ctx, async (tx) => {
      await requireMember(tx, input.userId);
      const existing = (
        await tx
          .select()
          .from(staffSchedules)
          .where(and(eq(staffSchedules.userId, input.userId), isNull(staffSchedules.cancelledAt)))
      ).map((r) => ({ ...r, kind: r.kind as ScheduleKind }));
      const block = {
        weekday: input.weekday,
        kind: input.kind,
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
      };
      const check = checkScheduleBlock(block, existing);
      if (!check.ok)
        throw unprocessable(`schedule_${check.reason}`, SCHEDULE_REFUSALS[check.reason]);
      await tx.insert(staffSchedules).values({
        id,
        schoolId: ctx.schoolId,
        userId: input.userId,
        ...block,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_schedule.create', targetId: id, details: { ...input } },
      };
    });
  }

  cancelSchedule(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffSchedules).where(eq(staffSchedules.id, id));
      if (!row) throw notFound('staff_schedule_not_found', 'Turno inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Il turno è già annullato.');
      await tx
        .update(staffSchedules)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffSchedules.id, id));
      return {
        result: { id },
        record: { action: 'staff_schedule.cancel', targetId: id, details: { ...input } },
      };
    });
  }

  // --- Badges -------------------------------------------------------------------------------

  badges(ctx: SchoolContext): Promise<StaffBadge[]> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ badge: staffBadges, userName: users.displayName })
        .from(staffBadges)
        .innerJoin(users, eq(users.id, staffBadges.userId))
        .orderBy(asc(staffBadges.code));
      return rows.map(({ badge, userName }) => ({
        id: badge.id,
        userId: badge.userId,
        userName,
        code: badge.code,
        cancellation: cancellationOf(badge),
      }));
    });
  }

  createBadge(ctx: SchoolContext, input: CreateStaffBadge): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffBadge');
    return this.actions.write(ctx, async (tx) => {
      await requireMember(tx, input.userId);
      const [taken] = await tx
        .select({ id: staffBadges.id })
        .from(staffBadges)
        .where(and(eq(staffBadges.code, input.code), isNull(staffBadges.cancelledAt)));
      if (taken) throw conflict('badge_taken', 'Questo badge è già di un’altra persona.');
      await tx.insert(staffBadges).values({
        id,
        schoolId: ctx.schoolId,
        userId: input.userId,
        code: input.code,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_badge.create', targetId: id, details: { ...input } },
      };
    });
  }

  cancelBadge(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffBadges).where(eq(staffBadges.id, id));
      if (!row) throw notFound('staff_badge_not_found', 'Badge inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Il badge è già restituito.');
      await tx
        .update(staffBadges)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffBadges.id, id));
      return {
        result: { id },
        record: { action: 'staff_badge.cancel', targetId: id, details: { ...input } },
      };
    });
  }

  // --- Clock-ins ----------------------------------------------------------------------------

  clockIns(ctx: SchoolContext, userId: string, month: string): Promise<StaffClockIn[]> {
    if (userId !== ctx.userId) requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await clockInsOf(tx, userId, month, true);
      return rows.map((r) => ({
        id: r.id,
        userId: r.userId,
        date: r.date,
        time: hhmm(r.time),
        direction: r.direction,
        source: r.source,
        reason: r.reason,
        note: r.note,
        batchId: r.batchId,
        recordedBy: r.recordedBy,
        recordedAt: r.createdAt.toISOString(),
        cancellation: cancellationOf(r),
      }));
    });
  }

  /** One clock-in from the paper sheet, or a correction by hand with its reason. */
  createClockIn(ctx: SchoolContext, input: CreateStaffClockIn): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffClockIn');
    return this.actions.write(ctx, async (tx) => {
      const policy = await staffAttendancePolicyOf(tx);
      requireSource(policy, input.source, input.reason);
      await requireNotOwnRecord(tx, ctx.userId, input.userId);
      await requireMember(tx, input.userId);
      await requireOpenMonth(tx, input.userId, input.date.slice(0, 7));
      const inserted = await tx
        .insert(staffClockIns)
        .values({
          id,
          schoolId: ctx.schoolId,
          userId: input.userId,
          date: input.date,
          time: input.time,
          direction: input.direction,
          source: input.source,
          reason: input.source === 'manual' ? (input.reason ?? null) : null,
          note: input.note ?? null,
          recordedBy: ctx.userId,
        })
        .onConflictDoNothing()
        .returning({ id: staffClockIns.id });
      if (inserted.length === 0)
        throw conflict('clock_in_exists', 'Questa timbratura è già nel registro.');
      return {
        result: { id },
        record: {
          action: 'staff_clock_in.create',
          targetId: id,
          details: {
            userId: input.userId,
            date: input.date,
            time: input.time,
            direction: input.direction,
            source: input.source,
            ...(input.reason ? { reason: input.reason } : {}),
          },
        },
      };
    });
  }

  /** The file of a badge reader: every line read is taken once, the others are reported. */
  importFile(ctx: SchoolContext, input: ImportClockFile): Promise<ClockImportResult> {
    const { rows, errors } = parseClockFile(input.content, input.format ?? 'csv');
    return this.importPunches(
      ctx,
      'device',
      rows.map((r) => ({ ...r, userId: undefined })),
      errors.map((e) => ({ line: e.line, message: FILE_ERRORS[e.reason] })),
    );
  }

  /** Clock-ins pushed by the API of a reader, by badge or by person. */
  importBatch(ctx: SchoolContext, input: ClockBatch): Promise<ClockImportResult> {
    return this.importPunches(
      ctx,
      'api',
      input.punches.map((p, i) => ({ ...p, line: i + 1 })),
      [],
    );
  }

  private importPunches(
    ctx: SchoolContext,
    source: 'device' | 'api',
    punches: {
      line: number;
      badge?: string | undefined;
      userId?: string | undefined;
      date: string;
      time: string;
      direction: 'in' | 'out';
    }[],
    errors: { line: number; message: string }[],
  ): Promise<ClockImportResult> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const batchId = newId('staffClockIn');
    return this.actions.write(ctx, async (tx) => {
      const policy = await staffAttendancePolicyOf(tx);
      requireSource(policy, source, null);
      const selfAllowed = await selfRecordingAllowed(tx);
      const badges = await tx
        .select({ code: staffBadges.code, userId: staffBadges.userId })
        .from(staffBadges)
        .where(isNull(staffBadges.cancelledAt));
      const byBadge = new Map(badges.map((b) => [b.code, b.userId]));
      const staff = new Set(await memberIds(tx));
      const closed = new Set(
        (
          await tx
            .select({
              userId: staffAttendanceClosings.userId,
              month: staffAttendanceClosings.month,
            })
            .from(staffAttendanceClosings)
            .where(isNull(staffAttendanceClosings.cancelledAt))
        ).map((c) => `${c.userId}|${c.month}`),
      );
      const problems = [...errors];
      let imported = 0;
      let duplicates = 0;
      for (const p of punches) {
        const userId = p.userId ?? (p.badge ? byBadge.get(p.badge) : undefined);
        if (!userId || !staff.has(userId)) {
          problems.push({
            line: p.line,
            message: p.badge
              ? `Il badge ${p.badge} non è di nessuno: assegnalo in «Badge».`
              : 'Persona non del personale della scuola.',
          });
          continue;
        }
        // The file or the batch is sent by a person, who may have written it (SEC-14): their own
        // rows are left to another person of the office, unless the school allows it.
        if (userId === ctx.userId && !selfAllowed) {
          problems.push({
            line: p.line,
            message: 'Le proprie timbrature le importa un’altra persona dell’ufficio.',
          });
          continue;
        }
        if (closed.has(`${userId}|${p.date.slice(0, 7)}`)) {
          problems.push({ line: p.line, message: 'Il mese è già chiuso: riaprilo prima.' });
          continue;
        }
        const inserted = await tx
          .insert(staffClockIns)
          .values({
            id: newId('staffClockIn'),
            schoolId: ctx.schoolId,
            userId,
            date: p.date,
            time: p.time,
            direction: p.direction,
            source,
            batchId,
            recordedBy: ctx.userId,
          })
          .onConflictDoNothing()
          .returning({ id: staffClockIns.id });
        if (inserted.length > 0) imported++;
        else duplicates++;
      }
      problems.sort((a, b) => a.line - b.line);
      return {
        result: { batchId, imported, duplicates, errors: problems },
        record: {
          action: 'staff_clock_in.import',
          targetId: batchId,
          details: { source, imported, duplicates, rejected: problems.length },
        },
      };
    });
  }

  cancelClockIn(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffClockIns).where(eq(staffClockIns.id, id));
      if (!row) throw notFound('staff_clock_in_not_found', 'Timbratura inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'La timbratura è già annullata.');
      await requireNotOwnRecord(tx, ctx.userId, row.userId);
      await requireOpenMonth(tx, row.userId, row.date.slice(0, 7));
      await tx
        .update(staffClockIns)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffClockIns.id, id));
      return {
        result: { id },
        record: { action: 'staff_clock_in.cancel', targetId: id, details: { ...input } },
      };
    });
  }

  // --- The month ----------------------------------------------------------------------------

  month(ctx: SchoolContext, userId: string, month: string): Promise<StaffAttendanceMonth> {
    if (userId !== ctx.userId) requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, (tx) => monthOf(tx, userId, month));
  }

  overview(ctx: SchoolContext, month: string): Promise<StaffAttendanceOverview> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const from = `${month}-01`;
      const to = lastDayOfMonth(month);
      const scheduled = await tx
        .selectDistinct({ userId: staffSchedules.userId })
        .from(staffSchedules)
        .where(
          and(
            isNull(staffSchedules.cancelledAt),
            lte(staffSchedules.validFrom, to),
            or(isNull(staffSchedules.validTo), gte(staffSchedules.validTo, from)),
          ),
        );
      const people = [];
      for (const { userId } of scheduled) {
        const m = await monthOf(tx, userId, month);
        people.push({
          userId,
          userName: m.userName,
          totals: m.totals,
          closed: m.closing !== null,
        });
      }
      people.sort((a, b) => a.userName.localeCompare(b.userName, 'it'));
      return { month, people };
    });
  }

  /** The closing of a month: its minutes owed and its overtime go into the hour bank. */
  close(ctx: SchoolContext, input: CloseStaffMonth): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffAttendanceClosing');
    return this.actions.write(ctx, async (tx) => {
      await requireNotOwnRecord(tx, ctx.userId, input.userId);
      const m = await monthOf(tx, input.userId, input.month);
      if (!m.scheduled)
        throw unprocessable('no_schedule', 'La persona non ha un orario di servizio nel mese.');
      if (m.closing) throw conflict('month_closed', 'Il mese è già chiuso.');
      const check = checkMonthClosing(input.month, m.totals, todayInItaly());
      if (!check.ok)
        throw unprocessable(
          check.reason,
          check.reason === 'month_not_over'
            ? 'Il mese non è ancora finito.'
            : `Ci sono ${m.totals.anomalies} giorni da correggere: timbrature mancanti o senza uscita.`,
        );
      const day = lastDayOfMonth(input.month);
      const name = monthName(input.month);
      const entry = async (kind: 'owed' | 'recovered', minutes: number, note: string) => {
        if (minutes <= 0) return null;
        const entryId = newId('hourBankEntry');
        await tx.insert(hourBankEntries).values({
          id: entryId,
          schoolId: ctx.schoolId,
          teacherId: input.userId,
          date: day,
          kind,
          minutes,
          note,
          recordedBy: ctx.userId,
        });
        return entryId;
      };
      const owedEntryId = await entry(
        'owed',
        m.totals.owedMinutes,
        `Ritardi e ore mancanti di ${name}`,
      );
      const overtimeEntryId = await entry(
        'recovered',
        m.totals.overtimeMinutes,
        `Straordinario di ${name}`,
      );
      await tx.insert(staffAttendanceClosings).values({
        id,
        schoolId: ctx.schoolId,
        userId: input.userId,
        month: input.month,
        expectedMinutes: m.totals.expectedMinutes,
        workedMinutes: m.totals.workedMinutes,
        lateMinutes: m.totals.lateMinutes,
        owedMinutes: m.totals.owedMinutes,
        overtimeMinutes: m.totals.overtimeMinutes,
        owedEntryId,
        overtimeEntryId,
        closedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'staff_attendance.close',
          targetId: id,
          details: {
            ...input,
            owedMinutes: m.totals.owedMinutes,
            overtimeMinutes: m.totals.overtimeMinutes,
          },
        },
      };
    });
  }

  /** Reopens a month: the closing and its movements of the hour bank are cancelled. */
  cancelClosing(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(staffAttendanceClosings)
        .where(eq(staffAttendanceClosings.id, id));
      if (!row) throw notFound('closing_not_found', 'Chiusura inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Il mese è già riaperto.');
      await requireNotOwnRecord(tx, ctx.userId, row.userId);
      const cancel = cancellationBy(ctx, input.reason);
      await tx
        .update(staffAttendanceClosings)
        .set(cancel)
        .where(eq(staffAttendanceClosings.id, id));
      const entries = [row.owedEntryId, row.overtimeEntryId].filter((e): e is string => !!e);
      if (entries.length > 0)
        await tx
          .update(hourBankEntries)
          .set(cancel)
          .where(and(inArray(hourBankEntries.id, entries), isNull(hourBankEntries.cancelledAt)));
      return {
        result: { id },
        record: { action: 'staff_attendance.reopen', targetId: id, details: { ...input } },
      };
    });
  }

  // --- Rest (riposo compensativo) from the personnel desk ----------------------------------

  myRestRequests(ctx: SchoolContext): Promise<StaffRestRequest[]> {
    requireAnyRole(ctx, rolesWith('staff.member'));
    return this.actions.read(ctx, (tx) => restRequestsOf(tx, ctx.userId));
  }

  /**
   * The pending requests this person decides: the same decider as the requests of the personnel
   * desk, by the school's choice (CONF-1) and a dated delegation of the principal (PERS-5).
   */
  restRequestsToDecide(ctx: SchoolContext): Promise<StaffRestRequest[]> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const policy = await staffDeciderPolicyOf(tx);
      const rows = (await restRequestsOf(tx, null)).filter(
        (r) => r.status === 'pending' && r.cancellation === null && r.applicantId !== ctx.userId,
      );
      const mine: StaffRestRequest[] = [];
      for (const r of rows) {
        const deciderRole = await restDeciderRoleOf(tx, r.applicantId, policy, today);
        if (!deciderRole) continue;
        const { ground } = await decisionGroundOf(
          tx,
          ctx,
          { deciderRole, applicantId: r.applicantId },
          today,
        );
        if (ground) mine.push(r);
      }
      return mine;
    });
  }

  requestRest(ctx: SchoolContext, input: CreateStaffRestRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, rolesWith('staff.member'));
    const id = newId('staffRestRequest');
    return this.actions.write(ctx, async (tx) => {
      // Who grants it is who decides the requests of the personnel desk (CONF-1).
      if (!staffRequestDecider(ctx.roles, await staffDeciderPolicyOf(tx)))
        throw unprocessable(
          'principal_request',
          'Il riposo compensativo del dirigente scolastico non si decide nella scuola.',
        );
      // A closed month is not changed: its totals are already in the hour bank.
      await requireOpenMonth(tx, ctx.userId, input.date.slice(0, 7));
      const credit = -(await balanceOf(tx, ctx.userId));
      const pending = (await restRequestsOf(tx, ctx.userId))
        .filter((r) => r.status === 'pending' && r.cancellation === null)
        .reduce((sum, r) => sum + r.minutes, 0);
      const check = checkRestRequest(input.minutes, credit, pending);
      if (!check.ok)
        throw unprocessable(
          check.reason,
          `Il credito di straordinario nella banca delle ore è di ${Math.max(0, credit)} minuti` +
            (pending > 0 ? `, ${pending} già chiesti.` : '.'),
        );
      await tx.insert(staffRestRequests).values({
        id,
        schoolId: ctx.schoolId,
        applicantId: ctx.userId,
        date: input.date,
        minutes: input.minutes,
        note: input.note ?? null,
      });
      return {
        result: { id },
        record: { action: 'staff_rest_request.create', targetId: id, details: { ...input } },
      };
    });
  }

  decideRest(
    ctx: SchoolContext,
    id: string,
    input: DecideStaffRestRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffRestRequests).where(eq(staffRestRequests.id, id));
      if (!row) throw notFound('rest_request_not_found', 'Richiesta inesistente.');
      const today = todayInItaly();
      const deciderRole = await restDeciderRoleOf(
        tx,
        row.applicantId,
        await staffDeciderPolicyOf(tx),
        today,
      );
      const { ground } = deciderRole
        ? await decisionGroundOf(tx, ctx, { deciderRole, applicantId: row.applicantId }, today)
        : { ground: null };
      if (!ground)
        throw forbidden(
          'not_your_decision',
          deciderRole === 'dsga'
            ? 'Il riposo compensativo lo concede il DSGA.'
            : deciderRole === 'vice_principal'
              ? 'Il riposo compensativo lo concede il vicario, su delega del dirigente.'
              : 'Il riposo compensativo lo concede il dirigente.',
        );
      if (row.applicantId === ctx.userId)
        throw forbidden('own_request', 'Non si decide una propria richiesta.');
      if (row.cancelledAt)
        throw unprocessable('request_withdrawn', 'La richiesta è stata ritirata.');
      if (row.status !== 'pending')
        throw conflict('already_decided', 'La richiesta è già stata decisa.');
      let hourBankEntryId: string | null = null;
      if (input.status === 'approved') {
        // Approving writes to the hour bank and lowers the day's hours due: not in a closed month.
        await requireOpenMonth(tx, row.applicantId, row.date.slice(0, 7));
        const credit = -(await balanceOf(tx, row.applicantId));
        const check = checkRestRequest(row.minutes, credit);
        if (!check.ok)
          throw unprocessable(
            check.reason,
            `Il credito di straordinario è ora di ${Math.max(0, credit)} minuti.`,
          );
        hourBankEntryId = newId('hourBankEntry');
        await tx.insert(hourBankEntries).values({
          id: hourBankEntryId,
          schoolId: ctx.schoolId,
          teacherId: row.applicantId,
          date: row.date,
          kind: 'owed',
          minutes: row.minutes,
          note: 'Riposo compensativo',
          recordedBy: ctx.userId,
        });
      }
      await tx
        .update(staffRestRequests)
        .set({
          status: input.status,
          decidedBy: ctx.userId,
          decidedAt: new Date(),
          decisionReason: input.reason ?? null,
          hourBankEntryId,
        })
        .where(eq(staffRestRequests.id, id));
      return {
        result: { id },
        record: {
          action: 'staff_rest_request.decide',
          targetId: id,
          details: { status: input.status, minutes: row.minutes, date: row.date },
        },
      };
    });
  }

  withdrawRest(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(staffRestRequests).where(eq(staffRestRequests.id, id));
      if (!row || row.applicantId !== ctx.userId)
        throw notFound('rest_request_not_found', 'Richiesta inesistente.');
      if (row.cancelledAt) throw unprocessable('request_withdrawn', 'La richiesta è già ritirata.');
      if (row.status !== 'pending')
        throw conflict('already_decided', 'La richiesta è già stata decisa.');
      await tx
        .update(staffRestRequests)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(staffRestRequests.id, id));
      return {
        result: { id },
        record: { action: 'staff_rest_request.withdraw', targetId: id, details: { ...input } },
      };
    });
  }
}

function requireSource(policy: StaffAttendancePolicy, source: ClockSource, reason?: string | null) {
  const check = checkClockIn({ source, reason: reason ?? null }, policy);
  if (check.ok) return;
  if (check.reason === 'reason_required')
    throw badRequest('reason_required', 'Una correzione a mano vuole il suo motivo.');
  throw unprocessable(
    'source_not_used',
    `La scuola non registra le presenze ${SOURCE_LABELS[source]}: lo decide in «Parametri».`,
  );
}

/** A member of the personnel today: never a family, nor who has left the school. */
async function requireMember(tx: TenantTransaction, userId: string) {
  if (!(await memberIds(tx, userId)).includes(userId))
    throw notFound('member_not_found', 'Persona non del personale della scuola.');
}

async function memberIds(tx: TenantTransaction, userId?: string): Promise<string[]> {
  const today = todayInItaly();
  const rows = await tx
    .selectDistinct({ userId: memberships.userId })
    .from(memberships)
    .where(
      and(
        userId ? eq(memberships.userId, userId) : undefined,
        inArray(memberships.role, [...rolesWith('staff.member')]),
        or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
      ),
    );
  return rows.map((r) => r.userId);
}

/**
 * Who grants rest to this person: the same role that decides their requests at the personnel
 * desk (`staffRequestDecider`, CONF-1), by their roles today. `null` for the principal.
 */
async function restDeciderRoleOf(
  tx: TenantTransaction,
  applicantId: string,
  policy: StaffDeciderPolicy,
  on: string,
): Promise<StaffRequestDeciderRole | null> {
  return staffRequestDecider(await rolesBetween(tx, applicantId, on, on), policy);
}

async function balanceOf(tx: TenantTransaction, userId: string): Promise<number> {
  const rows = await tx
    .select({ kind: hourBankEntries.kind, minutes: hourBankEntries.minutes })
    .from(hourBankEntries)
    .where(and(eq(hourBankEntries.teacherId, userId), isNull(hourBankEntries.cancelledAt)));
  return hourBankBalance(rows);
}

async function restRequestsOf(
  tx: TenantTransaction,
  applicantId: string | null,
): Promise<StaffRestRequest[]> {
  const rows = await tx
    .select({ r: staffRestRequests, name: users.displayName })
    .from(staffRestRequests)
    .innerJoin(users, eq(users.id, staffRestRequests.applicantId))
    .where(applicantId ? eq(staffRestRequests.applicantId, applicantId) : undefined)
    .orderBy(asc(staffRestRequests.date), asc(staffRestRequests.createdAt));
  return rows.map(({ r, name }) => ({
    id: r.id,
    applicantId: r.applicantId,
    applicantName: name,
    date: r.date,
    minutes: r.minutes,
    note: r.note,
    status: r.status,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    decisionReason: r.decisionReason,
    submittedAt: r.createdAt.toISOString(),
    cancellation: cancellationOf(r),
  }));
}

async function clockInsOf(tx: TenantTransaction, userId: string, month: string, all = false) {
  return tx
    .select()
    .from(staffClockIns)
    .where(
      and(
        eq(staffClockIns.userId, userId),
        gte(staffClockIns.date, `${month}-01`),
        lte(staffClockIns.date, lastDayOfMonth(month)),
        all ? undefined : isNull(staffClockIns.cancelledAt),
      ),
    )
    .orderBy(asc(staffClockIns.date), asc(staffClockIns.time));
}

async function closingOf(tx: TenantTransaction, userId: string, month: string) {
  const [row] = await tx
    .select()
    .from(staffAttendanceClosings)
    .where(
      and(
        eq(staffAttendanceClosings.userId, userId),
        eq(staffAttendanceClosings.month, month),
        isNull(staffAttendanceClosings.cancelledAt),
      ),
    );
  return row;
}

/** A closed month is not changed: reopen it first (its hour bank movements are cancelled). */
async function requireOpenMonth(tx: TenantTransaction, userId: string, month: string) {
  if (await closingOf(tx, userId, month))
    throw conflict('month_closed', 'Il mese è chiuso: riaprilo prima di correggere.');
}

/** A person's month as the register computes it under the school's choices. */
async function monthOf(
  tx: TenantTransaction,
  userId: string,
  month: string,
): Promise<StaffAttendanceMonth> {
  const from = `${month}-01`;
  const to = lastDayOfMonth(month);
  const policy = await staffAttendancePolicyOf(tx);
  const [user] = await tx
    .select({ name: users.displayName })
    .from(users)
    .where(eq(users.id, userId));
  if (!user) throw notFound('member_not_found', 'Persona non del personale della scuola.');
  const blocks = (
    await tx
      .select()
      .from(staffSchedules)
      .where(and(eq(staffSchedules.userId, userId), isNull(staffSchedules.cancelledAt)))
  ).map((b) => ({
    ...b,
    kind: b.kind as ScheduleKind,
    startsAt: hhmm(b.startsAt),
    endsAt: hhmm(b.endsAt),
  }));
  const punches = await clockInsOf(tx, userId, month);
  const absences = await tx
    .select()
    .from(staffAbsences)
    .where(
      and(
        eq(staffAbsences.userId, userId),
        isNull(staffAbsences.cancelledAt),
        isNull(staffAbsences.fromSlot),
        lte(staffAbsences.startsOn, to),
        gte(staffAbsences.endsOn, from),
      ),
    );
  const closures = await tx
    .select()
    .from(calendarClosures)
    .where(
      and(
        isNull(calendarClosures.cancelledAt),
        isNull(calendarClosures.campusId),
        isNull(calendarClosures.classGroupId),
        lte(calendarClosures.startsOn, to),
        gte(calendarClosures.endsOn, from),
      ),
    );
  const rest = (await restRequestsOf(tx, userId)).filter(
    (r) => r.status === 'approved' && r.cancellation === null && r.date.startsWith(month),
  );
  const today = todayInItaly();
  const days = daysOfMonth(month).map((date) => {
    const mine = punches.filter((p) => p.date === date);
    const day = attendanceDay(
      {
        date,
        blocks: scheduleOn(blocks, date),
        punches: mine.map((p) => ({
          time: hhmm(p.time),
          direction: p.direction as 'in' | 'out',
        })),
        restMinutes: rest.filter((r) => r.date === date).reduce((s, r) => s + r.minutes, 0),
        absent: absences.some((a) => a.startsOn <= date && a.endsOn >= date),
        closure: closures.find((c) => c.startsOn <= date && c.endsOn >= date)?.kind ?? null,
      },
      policy,
      today,
    );
    return {
      ...day,
      punches: mine.map((p) => ({
        id: p.id,
        time: hhmm(p.time),
        direction: p.direction,
        source: p.source,
      })),
    };
  });
  const closing = await closingOf(tx, userId, month);
  return {
    userId,
    userName: user.name,
    month,
    recording: policy.recording,
    scheduled: blocks.some((b) => b.validFrom <= to && (b.validTo === null || b.validTo >= from)),
    days,
    totals: attendanceTotals(days),
    closing: closing
      ? {
          id: closing.id,
          closedAt: closing.createdAt.toISOString(),
          closedBy: closing.closedBy,
          owedMinutes: closing.owedMinutes,
          overtimeMinutes: closing.overtimeMinutes,
        }
      : null,
    hourBankBalance: await balanceOf(tx, userId),
  };
}
