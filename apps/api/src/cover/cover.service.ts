import { Injectable } from '@nestjs/common';
import type {
  AnticipateCover,
  AssignCover,
  AvailabilityList,
  CancelRequest,
  CoverDashboard,
  CreateAvailability,
  CreatedResponse,
  CreateHourBankEntry,
  CreateStaffAbsence,
  HourBank,
  ResolveCover,
  StaffAbsence,
} from '@registro/contracts';
import {
  availabilityTypes,
  classEvents,
  classGroups,
  coverSupervisions,
  hourBankEntries,
  memberships,
  schoolYears,
  staffAbsences,
  staffAvailability,
  studentPlans,
  subjects,
  substitutions,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  absenceCovers,
  anticipations,
  type ClassDayLesson,
  checkStaffAbsence,
  classChangeSlot,
  classDayChanges,
  contestedHours,
  coverReasons,
  entriesOn,
  followedStudentsAway,
  hourBankBalance,
  isoWeekday,
  newId,
  openOwedMinutes,
  presenceAt,
  rankCandidates,
  rolesWith,
  sheetHasSignatures,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classDayStatus } from '../calendar/school-calendar';
import { recordClassChange } from '../class-events/class-changes';
import {
  PRESIDENZA_ROLES,
  requireAnyRole,
  STAFF_ADMIN_ROLES,
  teachesClass,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { enrolledOn, presenceInputs } from '../presence/day-presence';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import {
  coverCriteriaOf,
  coverOptionsOf,
  requireNotOwnRecord,
  substitutionSignaturePolicyOf,
} from '../school-settings/criteria';
import { signatureTraces, withProgress } from '../substitutions/signature-traces';
import { insertSubstitution, teacherBusy } from '../substitutions/substitutions.service';
import { tripCompanionAbsences, tripHoursOfClasses } from '../trips/trip-days';
import { activeTypeOf, rowsOf } from './availability-types.service';

type Absence = typeof staffAbsences.$inferSelect;
type DayPlan = Awaited<ReturnType<CoverService['dayPlan']>>;
/**
 * What a teacher's own lessons leave of an hour: none (`free`), all with their class away
 * (`freed`), support lessons whose followed students are all away (`followed`), a support lesson
 * in the class to cover (`in_class`), or a lesson to keep (`busy`).
 */
type HourState = 'free' | 'freed' | 'followed' | 'in_class' | 'busy';

/** Standing absences that include `date`. */
export async function absencesOn(tx: TenantTransaction, date: string): Promise<Absence[]> {
  return tx
    .select()
    .from(staffAbsences)
    .where(
      and(
        isNull(staffAbsences.cancelledAt),
        lte(staffAbsences.startsOn, date),
        gte(staffAbsences.endsOn, date),
      ),
    );
}

/** The standing «classe vigilata da» marks of a day, by `teachingId:slot` (SUB-9). */
export async function supervisionsOn(
  tx: TenantTransaction,
  date: string,
): Promise<Map<string, { id: string; name: string; at: string; userId: string }>> {
  const rows = await tx
    .select({ s: coverSupervisions, name: users.displayName })
    .from(coverSupervisions)
    .innerJoin(users, eq(users.id, coverSupervisions.supervisedBy))
    .where(and(eq(coverSupervisions.date, date), isNull(coverSupervisions.cancelledAt)));
  return new Map(
    rows.map(({ s, name }) => [
      `${s.teachingId}:${s.slot}`,
      { id: s.id, name, at: s.createdAt.toISOString(), userId: s.supervisedBy },
    ]),
  );
}

function supervisionOf(mark: { id: string; name: string; at: string } | undefined) {
  return mark ? { id: mark.id, name: mark.name, at: mark.at } : null;
}

/**
 * Staff absences, «ore a disposizione», hour bank, and the cover dashboard of the vice-presidenza:
 * the hours an absence leaves uncovered and who is free for each, best first; choosing one
 * creates the authorised substitution.
 */
@Injectable()
export class CoverService {
  constructor(private readonly actions: SchoolActions) {}

  createAbsence(ctx: SchoolContext, input: CreateStaffAbsence): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffAbsence');
    return this.actions.write(ctx, async (tx) => {
      const check = checkStaffAbsence({
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        fromSlot: input.fromSlot ?? null,
        toSlot: input.toSlot ?? null,
      });
      if (!check.ok)
        throw badRequest(
          check.reason,
          check.reason === 'slots_invalid'
            ? 'Le ore si indicano solo per un giorno, dalla prima all’ultima.'
            : 'La fine non può precedere l’inizio.',
        );
      await this.requireMember(tx, input.userId);
      await tx.insert(staffAbsences).values({
        id,
        schoolId: ctx.schoolId,
        userId: input.userId,
        kind: input.kind,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        fromSlot: input.fromSlot ?? null,
        toSlot: input.toSlot ?? null,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      // The kind can reveal health: it stays out of the audit log.
      return {
        result: { id },
        record: {
          action: 'staff_absence.create',
          targetId: id,
          details: { userId: input.userId, startsOn: input.startsOn, endsOn: input.endsOn },
        },
      };
    });
  }

  cancelAbsence(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.cancel(ctx, id, input, staffAbsences, 'staff_absence');
  }

  absences(ctx: SchoolContext, from: string, to: string): Promise<StaffAbsence[]> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({ row: staffAbsences, displayName: users.displayName })
        .from(staffAbsences)
        .innerJoin(users, eq(users.id, staffAbsences.userId))
        .where(and(lte(staffAbsences.startsOn, to), gte(staffAbsences.endsOn, from)))
        .orderBy(asc(staffAbsences.startsOn));
      return rows.map(({ row, displayName }) => ({
        id: row.id,
        userId: row.userId,
        displayName,
        kind: row.kind,
        startsOn: row.startsOn,
        endsOn: row.endsOn,
        fromSlot: row.fromSlot,
        toSlot: row.toSlot,
        note: row.note,
        cancellation: cancellationOf(row),
      }));
    });
  }

  createAvailability(ctx: SchoolContext, input: CreateAvailability): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('staffAvailability');
    return this.actions.write(ctx, async (tx) => {
      await this.requireMember(tx, input.teacherId);
      await tx.insert(staffAvailability).values({
        id,
        schoolId: ctx.schoolId,
        teacherId: input.teacherId,
        weekday: input.weekday,
        slot: input.slot,
        validFrom: input.validFrom,
        validTo: input.validTo ?? null,
        typeId: input.typeId ? (await activeTypeOf(tx, input.typeId)).id : null,
        note: input.note || null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_availability.create', targetId: id, details: { ...input } },
      };
    });
  }

  /** The hours at disposal in force on a date, every weekday. */
  availability(ctx: SchoolContext, on: string): Promise<AvailabilityList> {
    requireAnyRole(ctx, [...new Set([...STAFF_ADMIN_ROLES, ...PRESIDENZA_ROLES])]);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          a: staffAvailability,
          teacherName: users.displayName,
          typeName: availabilityTypes.name,
        })
        .from(staffAvailability)
        .innerJoin(users, eq(users.id, staffAvailability.teacherId))
        .leftJoin(availabilityTypes, eq(availabilityTypes.id, staffAvailability.typeId))
        .where(
          and(
            isNull(staffAvailability.cancelledAt),
            lte(staffAvailability.validFrom, on),
            or(isNull(staffAvailability.validTo), gte(staffAvailability.validTo, on)),
          ),
        )
        .orderBy(asc(staffAvailability.weekday), asc(staffAvailability.slot));
      return rows.map(({ a, teacherName, typeName }) => ({
        id: a.id,
        teacherId: a.teacherId,
        teacherName,
        weekday: a.weekday,
        slot: a.slot,
        typeId: a.typeId,
        typeName,
        note: a.note,
        validFrom: a.validFrom,
        validTo: a.validTo,
      }));
    });
  }

  cancelAvailability(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.cancel(ctx, id, input, staffAvailability, 'staff_availability');
  }

  createBankEntry(ctx: SchoolContext, input: CreateHourBankEntry): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    const id = newId('hourBankEntry');
    return this.actions.write(ctx, async (tx) => {
      if (input.kind !== 'adjustment' && input.minutes < 0)
        throw badRequest('minutes_positive', 'I minuti dovuti o recuperati sono positivi.');
      await requireNotOwnRecord(tx, ctx.userId, input.teacherId);
      await this.requireMember(tx, input.teacherId);
      await tx.insert(hourBankEntries).values({
        id,
        schoolId: ctx.schoolId,
        teacherId: input.teacherId,
        date: input.date,
        kind: input.kind,
        minutes: input.minutes,
        note: input.note ?? null,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'hour_bank.create', targetId: id, details: { ...input } },
      };
    });
  }

  cancelBankEntry(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.cancel(ctx, id, input, hourBankEntries, 'hour_bank', async (tx) => {
      const [row] = await tx
        .select({ teacherId: hourBankEntries.teacherId })
        .from(hourBankEntries)
        .where(eq(hourBankEntries.id, id));
      if (row) await requireNotOwnRecord(tx, ctx.userId, row.teacherId);
    });
  }

  /** The administration, or the teacher their own. */
  hourBank(ctx: SchoolContext, teacherId: string): Promise<HourBank> {
    if (teacherId !== ctx.userId) requireAnyRole(ctx, STAFF_ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(hourBankEntries)
        .where(eq(hourBankEntries.teacherId, teacherId))
        .orderBy(asc(hourBankEntries.date), asc(hourBankEntries.createdAt));
      return {
        teacherId,
        balance: hourBankBalance(rows.filter((r) => r.cancelledAt === null)),
        owed: openOwedMinutes(
          rows.filter((r) => r.cancelledAt === null),
          todayInItaly(),
        ),
        entries: rows.map((r) => ({
          id: r.id,
          date: r.date,
          kind: r.kind,
          minutes: r.minutes,
          substitutionId: r.substitutionId,
          note: r.note,
          cancellation: cancellationOf(r),
        })),
      };
    });
  }

  /** The hours absences leave uncovered on `date`, with the free teachers for each. */
  dashboard(ctx: SchoolContext, date: string, campusId?: string): Promise<CoverDashboard> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, (tx) => this.dashboardIn(tx, date, campusId));
  }

  /**
   * The dashboard in a transaction, without checking who asks: the presidenza reads it whole
   * (`dashboard`), the day's sheet of the ATA personnel only what it may show (SUB-9).
   */
  async dashboardIn(
    tx: TenantTransaction,
    date: string,
    campusId?: string,
  ): Promise<CoverDashboard> {
    // Staff absences, and the companions of a trip in its hours (TRIP-3).
    const absences: {
      userId: string;
      startsOn: string;
      endsOn: string;
      fromSlot: number | null;
      toSlot: number | null;
    }[] = [...(await absencesOn(tx, date)), ...(await tripCompanionAbsences(tx, date))];
    const absentAt = (userId: string, slot: number) =>
      absences.some((a) => a.userId === userId && absenceCovers(a, date, slot));
    const found: Omit<CoverDashboard['uncovered'][number], 'contested'>[] = [];
    const covered: CoverDashboard['covered'] = [];
    const resolved: CoverDashboard['resolved'] = [];
    // The plessi where each teacher has a class today (SUB-4): a dashboard of one plesso proposes
    // its teachers and those with no class at all, as the school's own tool does.
    const campusesOf = await this.teacherCampuses(tx, date);
    const inCampus = (teacherId: string) => {
      const mine = campusesOf.get(teacherId);
      return !campusId || !mine || mine.size === 0 || mine.has(campusId);
    };
    const teachers = (await this.teachers(tx, date)).filter((t) => inCampus(t.id));
    const bank = await this.balances(tx);
    const monthStart = `${date.slice(0, 8)}01`;
    const monthly = await tx
      .select({ substituteId: substitutions.substituteId })
      .from(substitutions)
      .where(
        and(
          isNull(substitutions.cancelledAt),
          gte(substitutions.date, monthStart),
          lte(substitutions.date, date),
        ),
      );
    const available = await tx
      .select()
      .from(staffAvailability)
      .where(
        and(
          isNull(staffAvailability.cancelledAt),
          eq(staffAvailability.weekday, isoWeekday(date)),
          lte(staffAvailability.validFrom, date),
          or(isNull(staffAvailability.validTo), gte(staffAvailability.validTo, date)),
        ),
      );
    // The school's types in order (archived ones count as untyped) and its ranking criteria.
    const types = new Map(
      (await rowsOf(tx)).filter((t) => t.archivedAt === null).map((t) => [t.id, t]),
    );
    const criteria = await coverCriteriaOf(tx);
    const options = await coverOptionsOf(tx);
    const signaturePolicy = await substitutionSignaturePolicyOf(tx);
    const plan = await this.dayPlan(tx, date);
    const followedAway = this.followedAway(tx, date);
    for (const absentId of [...new Set(absences.map((a) => a.userId))]) {
      const posts = await teachingsOn(tx, absentId, date);
      if (posts.length === 0) continue;
      const entries = entriesOn(
        await tx
          .select()
          .from(timetableEntries)
          .where(
            inArray(
              timetableEntries.teachingId,
              posts.map((p) => p.id),
            ),
          ),
        date,
      );
      for (const entry of entries) {
        if (!absentAt(absentId, entry.slot)) continue;
        const post = posts.find((p) => p.id === entry.teachingId);
        if (!post) continue;
        const [cls] = await tx
          .select()
          .from(classGroups)
          .where(eq(classGroups.id, post.classGroupId));
        if (!cls || !(await classDayStatus(tx, cls, date)).lessonDay) continue;
        if (campusId && cls.campusId !== campusId) continue;
        const trip = (await tripHoursOfClasses(tx, [cls.id], date)).get(cls.id);
        if (trip && entry.slot >= trip.fromSlot && entry.slot <= trip.toSlot) continue;
        const supportPost = post.kind === 'support';
        // With every followed student away, an absent support teacher leaves nobody to support.
        if (supportPost && (await followedAway(cls.id, entry.slot))) continue;
        if (
          await this.coTeacherPresent(tx, cls.id, entry.teachingId, entry.slot, date, absentAt, {
            supportPost,
          })
        )
          continue;
        const [subject] = await tx
          .select({ name: subjects.name })
          .from(subjects)
          .where(eq(subjects.id, post.subjectId));
        const hour = {
          teachingId: entry.teachingId,
          classGroupId: cls.id,
          className: `${cls.level}ª ${cls.section}`,
          subjectId: post.subjectId,
          subjectName: subject?.name ?? '',
          slot: entry.slot,
          durationMinutes: entry.durationMinutes,
          absentTeacherId: absentId,
          absentTeacherName: teachers.find((t) => t.id === absentId)?.displayName ?? '',
        };
        // Solved without a substitute: the class enters later or leaves earlier (SUB-6).
        const change = plan.changes.find(
          (e) =>
            e.classGroupId === cls.id &&
            e.fromSlot !== null &&
            entry.slot >= e.fromSlot &&
            entry.slot <= (e.toSlot ?? e.fromSlot),
        );
        if (change && (change.kind === 'late_entry' || change.kind === 'early_exit')) {
          resolved.push({
            ...hour,
            kind: change.kind,
            classEventId: change.id,
            noticeId: change.noticeId,
          });
          continue;
        }
        // An hour already given stays on the dashboard with its substitute, to take back.
        const [given] = await tx
          .select({
            id: substitutions.id,
            substituteId: substitutions.substituteId,
            substituteName: users.displayName,
            seenAt: substitutions.seenAt,
            kind: substitutions.kind,
            movedSlot: substitutions.movedSlot,
          })
          .from(substitutions)
          .innerJoin(users, eq(users.id, substitutions.substituteId))
          .where(
            and(
              eq(substitutions.teachingId, entry.teachingId),
              eq(substitutions.date, date),
              eq(substitutions.slot, entry.slot),
              isNull(substitutions.cancelledAt),
            ),
          )
          .limit(1);
        if (given) {
          covered.push({
            ...hour,
            substitutionId: given.id,
            substituteId: given.substituteId,
            substituteName: given.substituteName,
            seenAt: given.seenAt?.toISOString() ?? null,
            kind: given.kind,
            movedSlot: given.movedSlot,
            // Filled below for the whole list, under the school's choice (SUB-7).
            ...withProgress(
              { paperSignature: null, lessonSignedAt: null },
              given.seenAt,
              signaturePolicy,
            ),
          });
          continue;
        }
        const candidates = [];
        for (const t of teachers) {
          if (t.id === absentId || absentAt(t.id, entry.slot)) continue;
          const own = plan.lessons.get(t.id) ?? [];
          const state = await this.hourState(plan, followedAway, t.id, entry.slot, cls.id);
          if (state === 'busy') continue;
          if (state === 'free' && (await teacherBusy(tx, t.id, date, entry.slot))) continue;
          if (plan.substituting.has(`${t.id}:${entry.slot}`)) continue;
          if (plan.anticipated.has(`${t.id}:${entry.slot}`)) continue;
          const present = own.filter((l) => !l.away);
          const slotAvailability = available.find(
            (a) => a.teacherId === t.id && a.slot === entry.slot,
          );
          const type = slotAvailability?.typeId ? types.get(slotAvailability.typeId) : undefined;
          const candidate = {
            teacherId: t.id,
            displayName: t.displayName,
            available: Boolean(slotAvailability),
            availableRank: type ? type.position : null,
            availableType: type ? { id: type.id, name: type.name } : null,
            owedMinutes: bank.get(t.id) ?? 0,
            substitutionsThisMonth: monthly.filter((m) => m.substituteId === t.id).length,
            teachesClass: await teachesClass(tx, t.id, cls.id, date),
            // A teacher whose own class is away in that hour is free: the hour is «freed».
            freed: state === 'freed',
            sameSection: (plan.sections.get(t.id) ?? new Set()).has(
              `${cls.schoolYearId}:${cls.section}`,
            ),
            // At school before the hour, or teaching right after it (they come in an hour early).
            atSchool: present.some((l) => l.slot < entry.slot || l.slot === entry.slot + 1),
            campusChange: present.some(
              (l) =>
                Math.abs(l.slot - entry.slot) === 1 &&
                l.campusId !== null &&
                cls.campusId !== null &&
                l.campusId !== cls.campusId,
            ),
            // Teaches in more plessi and has no lesson next to the hour: they may be elsewhere.
            checkCampus:
              (campusesOf.get(t.id)?.size ?? 0) > 1 &&
              !present.some((l) => Math.abs(l.slot - entry.slot) === 1),
            supportTeacher: plan.supportTeachers.has(t.id),
            supportInClass: state === 'in_class',
            followedStudentAbsent: state === 'followed',
          };
          candidates.push({
            ...candidate,
            reasons: coverReasons(candidate, { absentIsSupport: supportPost }),
          });
        }
        // Besides a substitute (SUB-6): who has the class's last hour and is free now can
        // anticipate it; the first or last hour of the class can be solved by moving the class.
        const lessonsOfClass = plan.classLessons.get(cls.id) ?? [];
        const free = new Set(candidates.filter((c) => !c.supportInClass).map((c) => c.teacherId));
        const offered = [];
        for (const a of anticipations(entry.slot, lessonsOfClass, (id) => free.has(id), options))
          offered.push({
            ...a,
            displayName: teachers.find((t) => t.id === a.teacherId)?.displayName ?? '',
            subjectName: await this.subjectOfPost(tx, a.teachingId),
          });
        found.push({
          ...hour,
          supportPost,
          candidates: rankCandidates(candidates, { absentIsSupport: supportPost }, criteria),
          anticipations: offered,
          ...classDayChanges(entry.slot, lessonsOfClass, options),
        });
      }
    }
    const byHour = (a: { slot: number; className: string }, b: typeof a) =>
      a.slot - b.slot || a.className.localeCompare(b.className);
    const contested = contestedHours(found);
    // «Classe vigilata da» (SUB-9): who of the ATA personnel watches the class meanwhile.
    const watched = await supervisionsOn(tx, date);
    const uncovered = found
      .map((h, i) => ({
        ...h,
        contested: contested[i] ?? false,
        supervision: watched.get(`${h.teachingId}:${h.slot}`) ?? null,
      }))
      // An hour nobody can take comes first: it needs a decision outside the list.
      .sort(
        (a, b) => Number(a.candidates.length > 0) - Number(b.candidates.length > 0) || byHour(a, b),
      );
    covered.sort(byHour);
    resolved.sort(byHour);
    const traceOf = await signatureTraces(
      tx,
      covered.map((c) => c.substitutionId),
    );
    return {
      date,
      covered: covered.map((c) => ({
        ...c,
        ...withProgress(
          traceOf(c.substitutionId),
          c.seenAt ? new Date(c.seenAt) : null,
          signaturePolicy,
        ),
      })),
      sheetSignatures: sheetHasSignatures(signaturePolicy),
      uncovered,
      resolved,
      classChanges: this.classChanges(plan, campusId),
    };
  }

  /**
   * The classes that enter later or leave earlier that day, one row per class and kind, for the
   * front desk: also the early exits of anticipations.
   */
  private classChanges(plan: DayPlan, campusId?: string): CoverDashboard['classChanges'] {
    const rows = new Map<string, CoverDashboard['classChanges'][number]>();
    for (const e of plan.changes) {
      if (e.kind !== 'late_entry' && e.kind !== 'early_exit') continue;
      const cls = plan.classOf.get(e.classGroupId);
      if (!cls || (campusId && cls.campusId !== campusId)) continue;
      const fromSlot = e.fromSlot ?? 1;
      const toSlot = e.toSlot ?? fromSlot;
      const key = `${cls.id}:${e.kind}`;
      const row = rows.get(key);
      if (row) {
        row.fromSlot = Math.min(row.fromSlot, fromSlot);
        row.toSlot = Math.max(row.toSlot, toSlot);
        continue;
      }
      rows.set(key, {
        classEventId: e.id,
        classGroupId: cls.id,
        className: `${cls.level}ª ${cls.section}`,
        campusId: cls.campusId,
        kind: e.kind,
        fromSlot,
        toSlot,
        atSlot: classChangeSlot(e.kind, plan.classLessons.get(cls.id) ?? []),
      });
    }
    return [...rows.values()].sort(
      (a, b) =>
        a.kind.localeCompare(b.kind) ||
        a.atSlot - b.atSlot ||
        a.className.localeCompare(b.className),
    );
  }

  private async subjectOfPost(tx: TenantTransaction, teachingId: string): Promise<string> {
    const [row] = await tx
      .select({ name: subjects.name })
      .from(teachings)
      .innerJoin(subjects, eq(subjects.id, teachings.subjectId))
      .where(eq(teachings.id, teachingId));
    return row?.name ?? '';
  }

  /**
   * An anticipation (SUB-6): the teacher of the class's last hour, free now, does it in the hour
   * to cover; the class leaves before that last hour (an early exit in the register, told to the
   * families if the school wants it). Only who the dashboard proposes for it.
   */
  anticipate(ctx: SchoolContext, input: AnticipateCover): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const options = await coverOptionsOf(tx);
      if (!options.anticipations)
        throw unprocessable('anticipations_off', 'La scuola non usa gli anticipi.');
      const target = await this.hourToCover(tx, input.teachingId, input.date, input.slot);
      const plan = await this.dayPlan(tx, input.date);
      const state = await this.hourState(
        plan,
        this.followedAway(tx, input.date),
        input.substituteId,
        input.slot,
        target.classGroupId,
      );
      const absences = [
        ...(await absencesOn(tx, input.date)),
        ...(await tripCompanionAbsences(tx, input.date)),
      ];
      const freeNow =
        (state === 'free' || state === 'freed' || state === 'followed') &&
        !plan.substituting.has(`${input.substituteId}:${input.slot}`) &&
        // Who anticipated is not free in the hour they left (SUB-6).
        !plan.anticipated.has(`${input.substituteId}:${input.slot}`) &&
        !absences.some(
          (a) => a.userId === input.substituteId && absenceCovers(a, input.date, input.slot),
        ) &&
        !(state === 'free' && (await teacherBusy(tx, input.substituteId, input.date, input.slot)));
      const lessonsOfClass = plan.classLessons.get(target.classGroupId) ?? [];
      // The class must be in school in the hour to cover: not entering later, leaving earlier
      // or on a trip.
      if (!lessonsOfClass.some((l) => l.slot === input.slot && !l.away))
        throw unprocessable('class_away', 'In quell’ora la classe non è a scuola.');
      const offer = anticipations(
        input.slot,
        lessonsOfClass,
        (id) => id === input.substituteId && freeNow,
        options,
      ).find((a) => a.teacherId === input.substituteId);
      if (!offer)
        throw unprocessable(
          'not_anticipation',
          'Anticipa solo chi ha l’ultima ora della classe oggi ed è libero adesso.',
        );
      const after = lessonsOfClass.map((l) =>
        l.slot === offer.movedSlot ? { ...l, away: true } : l,
      );
      const change = await recordClassChange(tx, ctx, {
        classGroupId: target.classGroupId,
        className: target.className,
        date: input.date,
        kind: 'early_exit',
        slot: offer.movedSlot,
        atSlot: classChangeSlot('early_exit', after),
        notifyFamilies: options.notifyFamilies,
      });
      const done = await insertSubstitution(
        tx,
        ctx,
        {
          teachingId: input.teachingId,
          date: input.date,
          slot: input.slot,
          substituteId: input.substituteId,
        },
        {
          substituteBusy: false,
          anticipation: { movedSlot: offer.movedSlot, classEventId: change.classEventId },
        },
      );
      return {
        result: done.result,
        record: {
          action: 'substitution.anticipate',
          targetId: done.result.id,
          details: {
            ...done.record.details,
            movedSlot: offer.movedSlot,
            classEventId: change.classEventId,
            noticeId: change.noticeId,
          },
        },
      };
    });
  }

  /**
   * An hour solved without a substitute (SUB-6): the class enters later (its first hour of the
   * day) or leaves earlier (its last), by an annotation of the class register; the families and
   * the students are told through the register if the school wants it.
   */
  resolve(ctx: SchoolContext, input: ResolveCover): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const options = await coverOptionsOf(tx);
      if (
        (input.kind === 'late_entry' && !options.lateEntries) ||
        (input.kind === 'early_exit' && !options.earlyExits)
      )
        throw unprocessable(
          'class_change_off',
          input.kind === 'late_entry'
            ? 'La scuola non usa le entrate posticipate.'
            : 'La scuola non usa le uscite anticipate.',
        );
      const target = await this.hourToCover(tx, input.teachingId, input.date, input.slot);
      const [given] = await tx
        .select({ id: substitutions.id })
        .from(substitutions)
        .where(
          and(
            eq(substitutions.teachingId, input.teachingId),
            eq(substitutions.date, input.date),
            eq(substitutions.slot, input.slot),
            isNull(substitutions.cancelledAt),
          ),
        )
        .limit(1);
      if (given)
        throw unprocessable('hour_covered', 'L’ora è già coperta: togli prima la supplenza.');
      const plan = await this.dayPlan(tx, input.date);
      const lessonsOfClass = plan.classLessons.get(target.classGroupId) ?? [];
      const here = lessonsOfClass.find((l) => l.slot === input.slot && !l.away);
      const changes = classDayChanges(input.slot, lessonsOfClass, options);
      if (!here || !(input.kind === 'late_entry' ? changes.lateEntry : changes.earlyExit))
        throw unprocessable(
          input.kind === 'late_entry' ? 'not_first_hour' : 'not_last_hour',
          input.kind === 'late_entry'
            ? 'Entra dopo solo la prima ora della classe, o quella dopo le ore già posticipate.'
            : 'Esce prima solo l’ultima ora della classe, o quella prima delle ore già anticipate.',
        );
      const after = lessonsOfClass.map((l) => (l.slot === input.slot ? { ...l, away: true } : l));
      const change = await recordClassChange(tx, ctx, {
        classGroupId: target.classGroupId,
        className: target.className,
        date: input.date,
        kind: input.kind,
        slot: input.slot,
        atSlot: classChangeSlot(input.kind, after),
        notifyFamilies: options.notifyFamilies,
      });
      return {
        result: { id: change.classEventId },
        record: {
          action: 'cover.resolve',
          targetId: change.classEventId,
          details: { ...input, classGroupId: target.classGroupId, noticeId: change.noticeId },
        },
      };
    });
  }

  /** An hour of a teaching post on a day, with its class on a day of lessons. */
  private async hourToCover(tx: TenantTransaction, teachingId: string, date: string, slot: number) {
    const [post] = await tx.select().from(teachings).where(eq(teachings.id, teachingId));
    if (!post) throw notFound('teaching_not_found', 'Cattedra inesistente.');
    const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, post.classGroupId));
    const entry = entriesOn(
      await tx.select().from(timetableEntries).where(eq(timetableEntries.teachingId, teachingId)),
      date,
    ).find((e) => e.slot === slot);
    if (!cls || !entry || !(await classDayStatus(tx, cls, date)).lessonDay)
      throw unprocessable('hour_not_in_timetable', 'In quell’ora la cattedra non ha lezione.');
    return { classGroupId: cls.id, className: `${cls.level}ª ${cls.section}` };
  }

  /** The choice on the dashboard: the substitution, and the hour bank if it recovers hours. */
  assign(ctx: SchoolContext, input: AssignCover): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      // Who the dashboard proposes is free even with a lesson of their own in that hour: their
      // class is away, their followed students are, or they support the class to cover.
      const [target] = await tx
        .select({ classGroupId: teachings.classGroupId })
        .from(teachings)
        .where(eq(teachings.id, input.teachingId));
      const plan = await this.dayPlan(tx, input.date);
      const state = target
        ? await this.hourState(
            plan,
            this.followedAway(tx, input.date),
            input.substituteId,
            input.slot,
            target.classGroupId,
          )
        : 'free';
      const done = await insertSubstitution(
        tx,
        ctx,
        {
          teachingId: input.teachingId,
          date: input.date,
          slot: input.slot,
          substituteId: input.substituteId,
        },
        plan.anticipated.has(`${input.substituteId}:${input.slot}`)
          ? // Who anticipated is not free in the hour they left (SUB-6).
            { substituteBusy: true }
          : state === 'free' || state === 'busy'
            ? {}
            : { substituteBusy: plan.substituting.has(`${input.substituteId}:${input.slot}`) },
      );
      if (input.recovers) {
        const [entry] = entriesOn(
          await tx
            .select()
            .from(timetableEntries)
            .where(eq(timetableEntries.teachingId, input.teachingId)),
          input.date,
        ).filter((e) => e.slot === input.slot);
        await tx.insert(hourBankEntries).values({
          id: newId('hourBankEntry'),
          schoolId: ctx.schoolId,
          teacherId: input.substituteId,
          date: input.date,
          kind: 'recovered',
          minutes: entry?.durationMinutes ?? 60,
          substitutionId: done.result.id,
          recordedBy: ctx.userId,
        });
      }
      return {
        result: done.result,
        record: { ...done.record, details: { ...done.record.details, recovers: input.recovers } },
      };
    });
  }

  /**
   * In co-teaching the class is not left alone if the other teacher of the hour is there. A
   * support teacher does not count for a curricular post: they are there for a student. For an
   * absent support teacher only another support teacher in the class counts.
   */
  private async coTeacherPresent(
    tx: TenantTransaction,
    classGroupId: string,
    teachingId: string,
    slot: number,
    date: string,
    absentAt: (userId: string, slot: number) => boolean,
    absent: { supportPost: boolean },
  ) {
    const others = entriesOn(
      await tx
        .select({
          weekday: timetableEntries.weekday,
          slot: timetableEntries.slot,
          durationMinutes: timetableEntries.durationMinutes,
          validFrom: timetableEntries.validFrom,
          validTo: timetableEntries.validTo,
          teachingId: timetableEntries.teachingId,
          teacherId: teachings.teacherId,
          kind: teachings.kind,
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .where(
          and(eq(timetableEntries.classGroupId, classGroupId), eq(timetableEntries.slot, slot)),
        ),
      date,
    );
    return others.some(
      (o) =>
        o.teachingId !== teachingId &&
        !absentAt(o.teacherId, slot) &&
        (o.kind === 'support') === absent.supportPost,
    );
  }

  /** What `teacherId`'s own lessons leave of `slot` (see `HourState`). */
  private async hourState(
    plan: DayPlan,
    followedAway: (classGroupId: string, slot: number) => Promise<boolean>,
    teacherId: string,
    slot: number,
    classToCover: string,
  ): Promise<HourState> {
    const here = (plan.lessons.get(teacherId) ?? []).filter((l) => l.slot === slot);
    if (here.length === 0) return 'free';
    const states: HourState[] = [];
    for (const l of here)
      states.push(
        l.away
          ? 'freed'
          : l.kind !== 'support'
            ? 'busy'
            : (await followedAway(l.classGroupId, slot))
              ? 'followed'
              : l.classGroupId === classToCover
                ? 'in_class'
                : 'busy',
      );
    if (states.includes('busy')) return 'busy';
    if (states.every((s) => s === 'freed')) return 'freed';
    if (states.every((s) => s === 'freed' || s === 'followed')) return 'followed';
    return 'in_class';
  }

  /**
   * Whether the followed students (with a PEI) of a class are all away in an hour, per class
   * once. Only that: never who they are; their plans are not read, only that one exists.
   */
  private followedAway(tx: TenantTransaction, date: string) {
    const byClass = new Map<string, Promise<(slot: number) => boolean>>();
    const load = async (classGroupId: string) => {
      const enrolled = await enrolledOn(tx, classGroupId, date);
      if (enrolled.length === 0) return () => false;
      const followed = (
        await tx
          .selectDistinct({ studentId: studentPlans.studentId })
          .from(studentPlans)
          .where(
            and(
              inArray(
                studentPlans.studentId,
                enrolled.map((e) => e.id),
              ),
              eq(studentPlans.kind, 'pei'),
            ),
          )
      ).map((r) => r.studentId);
      if (followed.length === 0) return () => false;
      const inputs = await presenceInputs(tx, classGroupId, followed, date);
      return (slot: number) =>
        followedStudentsAway(
          followed.map((id) =>
            presenceAt(inputs.get(id) ?? { events: [], outOfClass: [] }, { slot, clock: null }),
          ),
        );
    };
    return async (classGroupId: string, slot: number) => {
      let check = byClass.get(classGroupId);
      if (!check) {
        check = load(classGroupId);
        byClass.set(classGroupId, check);
      }
      return (await check)(slot);
    };
  }

  /**
   * Every teacher's own lessons on `date`, each marked `away` when its class is not in school in
   * that hour (closed, on a trip, on a stage or an outing in the register); the sections they teach
   * in this year; and who already covers an hour that day.
   */
  private async dayPlan(tx: TenantTransaction, date: string) {
    const rows = await tx
      .select({
        entry: timetableEntries,
        teacherId: teachings.teacherId,
        classGroupId: teachings.classGroupId,
        kind: teachings.kind,
      })
      .from(timetableEntries)
      .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId));
    const today = entriesOn(
      rows.map((r) => r.entry),
      date,
    );
    const owners = new Map(rows.map((r) => [r.entry.id, r]));
    const classes = await tx.select().from(classGroups);
    const classOf = new Map(classes.map((c) => [c.id, c]));
    const used = [...new Set(today.map((e) => owners.get(e.id)?.classGroupId ?? ''))].filter(
      Boolean,
    );
    const trips = await tripHoursOfClasses(tx, used, date);
    const events = used.length
      ? await tx
          .select()
          .from(classEvents)
          .where(
            and(
              inArray(classEvents.classGroupId, used),
              eq(classEvents.date, date),
              // A late entry or an early exit (SUB-6) frees the hour as a trip does.
              inArray(classEvents.kind, [
                'field_trip',
                'work_placement',
                'late_entry',
                'early_exit',
              ]),
              isNull(classEvents.cancelledAt),
            ),
          )
      : [];
    const closed = new Set<string>();
    for (const id of used) {
      const cls = classOf.get(id);
      if (cls && !(await classDayStatus(tx, cls, date)).lessonDay) closed.add(id);
    }
    const awayAt = (classGroupId: string, slot: number) => {
      if (closed.has(classGroupId)) return true;
      const trip = trips.get(classGroupId);
      if (trip && slot >= trip.fromSlot && slot <= trip.toSlot) return true;
      return events.some(
        (e) =>
          e.classGroupId === classGroupId &&
          (e.fromSlot === null || (slot >= e.fromSlot && slot <= (e.toSlot ?? e.fromSlot))),
      );
    };
    const lessons = new Map<
      string,
      {
        slot: number;
        classGroupId: string;
        campusId: string | null;
        kind: (typeof teachings.$inferSelect)['kind'];
        away: boolean;
      }[]
    >();
    // Each class's lessons of the day, for late entries, early exits and anticipations (SUB-6).
    const classLessons = new Map<string, ClassDayLesson[]>();
    for (const e of today) {
      const owner = owners.get(e.id);
      if (!owner) continue;
      classLessons.set(owner.classGroupId, [
        ...(classLessons.get(owner.classGroupId) ?? []),
        {
          slot: e.slot,
          teacherId: owner.teacherId,
          teachingId: e.teachingId,
          support: owner.kind === 'support',
          away: awayAt(owner.classGroupId, e.slot),
        },
      ]);
      const list = lessons.get(owner.teacherId) ?? [];
      list.push({
        slot: e.slot,
        classGroupId: owner.classGroupId,
        campusId: classOf.get(owner.classGroupId)?.campusId ?? null,
        kind: owner.kind,
        away: awayAt(owner.classGroupId, e.slot),
      });
      lessons.set(owner.teacherId, list);
    }
    const posts = await tx
      .select({
        teacherId: teachings.teacherId,
        classGroupId: teachings.classGroupId,
        kind: teachings.kind,
      })
      .from(teachings);
    const years = new Set(
      (
        await tx
          .select({ id: schoolYears.id })
          .from(schoolYears)
          .where(and(lte(schoolYears.startsOn, date), gte(schoolYears.endsOn, date)))
      ).map((y) => y.id),
    );
    // Who holds a support post this year.
    const supportTeachers = new Set(
      posts
        .filter(
          (p) => p.kind === 'support' && years.has(classOf.get(p.classGroupId)?.schoolYearId ?? ''),
        )
        .map((p) => p.teacherId),
    );
    const sections = new Map<string, Set<string>>();
    for (const p of posts) {
      const cls = classOf.get(p.classGroupId);
      if (!cls) continue;
      const set = sections.get(p.teacherId) ?? new Set<string>();
      set.add(`${cls.schoolYearId}:${cls.section}`);
      sections.set(p.teacherId, set);
    }
    const given = await tx
      .select({
        substituteId: substitutions.substituteId,
        slot: substitutions.slot,
        movedSlot: substitutions.movedSlot,
      })
      .from(substitutions)
      .where(and(eq(substitutions.date, date), isNull(substitutions.cancelledAt)));
    const substituting = new Set(given.map((r) => `${r.substituteId}:${r.slot}`));
    // Who anticipated is not proposed in the hour they left (SUB-6).
    const anticipated = new Set(
      given.filter((r) => r.movedSlot !== null).map((r) => `${r.substituteId}:${r.movedSlot}`),
    );
    // The late entries and early exits of the day, for the hours they solve and the front desk.
    const changes = await tx
      .select()
      .from(classEvents)
      .where(
        and(
          eq(classEvents.date, date),
          inArray(classEvents.kind, ['late_entry', 'early_exit']),
          isNull(classEvents.cancelledAt),
        ),
      );
    return {
      lessons,
      sections,
      substituting,
      supportTeachers,
      classLessons,
      anticipated,
      changes,
      classOf,
    };
  }

  /** For each teacher, the plessi of the classes they teach on a date. */
  private async teacherCampuses(tx: TenantTransaction, date: string) {
    const rows = await tx
      .select({ teacherId: teachings.teacherId, campusId: classGroups.campusId })
      .from(teachings)
      .innerJoin(classGroups, eq(classGroups.id, teachings.classGroupId))
      .innerJoin(schoolYears, eq(schoolYears.id, teachings.schoolYearId))
      .where(
        and(
          lte(schoolYears.startsOn, date),
          gte(schoolYears.endsOn, date),
          or(isNull(teachings.startsOn), lte(teachings.startsOn, date)),
          or(isNull(teachings.endsOn), gte(teachings.endsOn, date)),
        ),
      );
    const result = new Map<string, Set<string>>();
    for (const r of rows) {
      const set = result.get(r.teacherId) ?? new Set<string>();
      if (r.campusId) set.add(r.campusId);
      result.set(r.teacherId, set);
    }
    return result;
  }

  private async teachers(tx: TenantTransaction, date: string) {
    const rows = await tx
      .select({ id: users.id, displayName: users.displayName })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(
        and(
          inArray(memberships.role, ['teacher', 'class_coordinator']),
          or(isNull(memberships.startsOn), lte(memberships.startsOn, date)),
          or(isNull(memberships.endsOn), gte(memberships.endsOn, date)),
        ),
      );
    const seen = new Map<string, { id: string; displayName: string }>();
    for (const r of rows) seen.set(r.id, r);
    return [...seen.values()];
  }

  private async balances(tx: TenantTransaction) {
    const rows = await tx.select().from(hourBankEntries).where(isNull(hourBankEntries.cancelledAt));
    const result = new Map<string, number>();
    for (const teacherId of new Set(rows.map((r) => r.teacherId)))
      result.set(teacherId, hourBankBalance(rows.filter((r) => r.teacherId === teacherId)));
    return result;
  }

  /** A member of the personnel today: never a family, nor who has left the school. */
  private async requireMember(tx: TenantTransaction, userId: string) {
    const today = todayInItaly();
    const rows = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.userId, userId),
          inArray(memberships.role, [...rolesWith('staff.member')]),
          or(isNull(memberships.endsOn), gte(memberships.endsOn, today)),
        ),
      )
      .limit(1);
    if (rows.length === 0)
      throw notFound('member_not_found', 'Persona non del personale della scuola.');
  }

  private cancel(
    ctx: SchoolContext,
    id: string,
    input: CancelRequest,
    table: typeof staffAbsences | typeof staffAvailability | typeof hourBankEntries,
    name: string,
    // A check of the row in the same transaction (nobody annuls their own hours, SEC-14).
    check?: (tx: TenantTransaction) => Promise<void>,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id));
      if (!row) throw notFound(`${name}_not_found`, 'Elemento inesistente.');
      if (check) await check(tx);
      await tx.update(table).set(cancellationBy(ctx, input.reason)).where(eq(table.id, id));
      return { result: { id }, record: { action: `${name}.cancel`, targetId: id, details: input } };
    });
  }
}
