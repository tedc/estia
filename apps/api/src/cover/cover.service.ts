import { Injectable } from '@nestjs/common';
import type {
  AssignCover,
  CancelRequest,
  CoverDashboard,
  CreateAvailability,
  CreatedResponse,
  CreateHourBankEntry,
  CreateStaffAbsence,
  HourBank,
  StaffAbsence,
} from '@registro/contracts';
import {
  classGroups,
  hourBankEntries,
  memberships,
  staffAbsences,
  staffAvailability,
  subjects,
  substitutions,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import {
  absenceCovers,
  checkStaffAbsence,
  entriesOn,
  hourBankBalance,
  isoWeekday,
  newId,
  openOwedMinutes,
  rankCandidates,
  rolesWith,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classDayStatus } from '../calendar/school-calendar';
import {
  PRESIDENZA_ROLES,
  requireAnyRole,
  STAFF_ADMIN_ROLES,
  teachesClass,
  teachingsOn,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { insertSubstitution, teacherBusy } from '../substitutions/substitutions.service';
import { tripCompanionAbsences, tripHoursOfClasses } from '../trips/trip-days';

type Absence = typeof staffAbsences.$inferSelect;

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
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'staff_availability.create', targetId: id, details: { ...input } },
      };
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
    return this.cancel(ctx, id, input, hourBankEntries, 'hour_bank');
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
  dashboard(ctx: SchoolContext, date: string): Promise<CoverDashboard> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.read(ctx, async (tx) => {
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
      const uncovered: CoverDashboard['uncovered'] = [];
      const teachers = await this.teachers(tx, date);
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
          const trip = (await tripHoursOfClasses(tx, [cls.id], date)).get(cls.id);
          if (trip && entry.slot >= trip.fromSlot && entry.slot <= trip.toSlot) continue;
          if (await this.coTeacherPresent(tx, cls.id, entry.teachingId, entry.slot, date, absentAt))
            continue;
          const covered = await tx
            .select({ id: substitutions.id })
            .from(substitutions)
            .where(
              and(
                eq(substitutions.teachingId, entry.teachingId),
                eq(substitutions.date, date),
                eq(substitutions.slot, entry.slot),
                isNull(substitutions.cancelledAt),
              ),
            )
            .limit(1);
          if (covered.length > 0) continue;
          const candidates = [];
          for (const t of teachers) {
            if (t.id === absentId || absentAt(t.id, entry.slot)) continue;
            if (await teacherBusy(tx, t.id, date, entry.slot)) continue;
            candidates.push({
              teacherId: t.id,
              displayName: t.displayName,
              available: available.some((a) => a.teacherId === t.id && a.slot === entry.slot),
              owedMinutes: bank.get(t.id) ?? 0,
              substitutionsThisMonth: monthly.filter((m) => m.substituteId === t.id).length,
              teachesClass: await teachesClass(tx, t.id, cls.id, date),
            });
          }
          const [subject] = await tx
            .select({ name: subjects.name })
            .from(subjects)
            .where(eq(subjects.id, post.subjectId));
          uncovered.push({
            teachingId: entry.teachingId,
            classGroupId: cls.id,
            className: `${cls.level}ª ${cls.section}`,
            subjectId: post.subjectId,
            subjectName: subject?.name ?? '',
            slot: entry.slot,
            durationMinutes: entry.durationMinutes,
            absentTeacherId: absentId,
            absentTeacherName: teachers.find((t) => t.id === absentId)?.displayName ?? '',
            candidates: rankCandidates(candidates),
          });
        }
      }
      uncovered.sort((a, b) => a.slot - b.slot || a.className.localeCompare(b.className));
      return { date, uncovered };
    });
  }

  /** The choice on the dashboard: the substitution, and the hour bank if it recovers hours. */
  assign(ctx: SchoolContext, input: AssignCover): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const done = await insertSubstitution(tx, ctx, {
        teachingId: input.teachingId,
        date: input.date,
        slot: input.slot,
        substituteId: input.substituteId,
      });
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

  /** In co-teaching the class is not left alone if the other teacher of the hour is there. */
  private async coTeacherPresent(
    tx: TenantTransaction,
    classGroupId: string,
    teachingId: string,
    slot: number,
    date: string,
    absentAt: (userId: string, slot: number) => boolean,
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
        })
        .from(timetableEntries)
        .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
        .where(
          and(eq(timetableEntries.classGroupId, classGroupId), eq(timetableEntries.slot, slot)),
        ),
      date,
    );
    return others.some((o) => o.teachingId !== teachingId && !absentAt(o.teacherId, slot));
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
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select({ id: table.id }).from(table).where(eq(table.id, id));
      if (!row) throw notFound(`${name}_not_found`, 'Elemento inesistente.');
      await tx.update(table).set(cancellationBy(ctx, input.reason)).where(eq(table.id, id));
      return { result: { id }, record: { action: `${name}.cancel`, targetId: id, details: input } };
    });
  }
}
