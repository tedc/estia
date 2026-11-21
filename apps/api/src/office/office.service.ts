import { Injectable } from '@nestjs/common';
import type { OfficeToday } from '@registro/contracts';
import {
  attendanceEvents,
  classGroups,
  enrollments,
  justifications,
  lessonSignatures,
  lessons,
  schoolYears,
  students,
  type TenantTransaction,
  teachings,
  timetableEntries,
  users,
} from '@registro/db';
import { addDays, classLabel, entriesOn } from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { classDayStatus } from '../calendar/school-calendar';
import { ADMIN_ROLES, requireAnyRole, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { awaitedDocuments } from '../delivery-campaigns/delivery-campaigns.service';
import { paperSignedHours } from '../paper-register/paper-hours';
import type { SchoolContext } from '../school-context/school-context';

const className = classLabel;

/**
 * The office's day, school-wide, in one answer: unsigned hours of the day before by class,
 * justifications waiting too long, guardians who never signed in, classes without a coordinator,
 * documents awaited by the open delivery campaigns (DOC-4).
 * For who runs the register (`register.admin`).
 */
@Injectable()
export class OfficeService {
  constructor(private readonly actions: SchoolActions) {}

  today(ctx: SchoolContext, date: string, olderThanDays: number): Promise<OfficeToday> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => ({
      date,
      unsignedYesterday: await unsignedByClass(tx, addDays(date, -1)),
      lateJustifications: await lateJustifications(tx, date, olderThanDays),
      guardiansWithoutFirstAccess: await withoutFirstAccess(tx),
      classesWithoutCoordinator: await withoutCoordinator(tx, date),
      awaitedDocuments: await awaitedDocuments(tx),
    }));
  }
}

async function unsignedByClass(tx: TenantTransaction, day: string) {
  const rows = await tx
    .select({ entry: timetableEntries, post: teachings, cls: classGroups })
    .from(timetableEntries)
    .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
    .innerJoin(classGroups, eq(classGroups.id, timetableEntries.classGroupId))
    .where(
      and(
        lte(timetableEntries.validFrom, day),
        or(isNull(timetableEntries.validTo), gte(timetableEntries.validTo, day)),
      ),
    );
  const signed = await tx
    .select({
      teacherId: lessonSignatures.teacherId,
      classGroupId: lessons.classGroupId,
      subjectId: lessons.subjectId,
      slot: lessons.slot,
    })
    .from(lessons)
    .innerJoin(lessonSignatures, eq(lessonSignatures.lessonId, lessons.id))
    .where(
      and(eq(lessons.date, day), isNull(lessons.cancelledAt), isNull(lessonSignatures.cancelledAt)),
    );
  // Hours signed on the day's sheet count where the school takes paper (HYB-11).
  signed.push(...(await paperSignedHours(tx, { from: day, to: day })).hours);
  const byClass = new Map<string, { className: string; expected: number; signed: number }>();
  const lessonDay = new Map<string, boolean>();
  for (const r of rows) {
    if (entriesOn([r.entry], day).length === 0) continue;
    if (!lessonDay.has(r.cls.id))
      lessonDay.set(r.cls.id, (await classDayStatus(tx, r.cls, day)).lessonDay);
    if (!lessonDay.get(r.cls.id)) continue;
    const c = byClass.get(r.cls.id) ?? { className: className(r.cls), expected: 0, signed: 0 };
    c.expected++;
    if (
      signed.some(
        (s) =>
          s.teacherId === r.post.teacherId &&
          s.classGroupId === r.cls.id &&
          s.subjectId === r.post.subjectId &&
          s.slot === r.entry.slot,
      )
    )
      c.signed++;
    byClass.set(r.cls.id, c);
  }
  return {
    date: day,
    classes: [...byClass.entries()]
      .filter(([, c]) => c.signed < c.expected)
      .map(([classGroupId, c]) => ({ classGroupId, ...c }))
      .sort((a, b) => a.className.localeCompare(b.className, 'it')),
  };
}

async function lateJustifications(tx: TenantTransaction, date: string, olderThanDays: number) {
  const before = addDays(date, -olderThanDays);
  const rows = await tx
    .select({ event: attendanceEvents, student: students })
    .from(attendanceEvents)
    .innerJoin(students, eq(students.id, attendanceEvents.studentId))
    .where(
      and(
        lt(attendanceEvents.date, before),
        isNull(attendanceEvents.cancelledAt),
        isNull(attendanceEvents.standingPermissionId),
        sql`not exists (select 1 from ${justifications} j where j.attendance_event_id = ${attendanceEvents.id} and j.cancelled_at is null)`,
      ),
    )
    .orderBy(asc(attendanceEvents.date), asc(students.familyName));
  if (rows.length === 0) return [];
  const enrolled = await tx
    .select({ e: enrollments })
    .from(enrollments)
    .where(
      inArray(
        enrollments.studentId,
        rows.map((r) => r.student.id),
      ),
    );
  return rows.map(({ event, student }) => {
    const span = enrolled.find(
      ({ e }) =>
        e.studentId === student.id &&
        e.startsOn <= event.date &&
        (e.endsOn === null || e.endsOn >= event.date),
    );
    return {
      attendanceEventId: event.id,
      studentId: student.id,
      givenName: student.givenName,
      familyName: student.familyName,
      classGroupId: span?.e.classGroupId ?? null,
      date: event.date,
      days: Math.round((Date.parse(date) - Date.parse(event.date)) / 86_400_000),
    };
  });
}

async function withoutFirstAccess(tx: TenantTransaction) {
  const ids = (
    await tx.execute<{ id: string }>(sql`select registro_guardians_without_first_access() as id`)
  ).rows.map((r) => r.id);
  if (ids.length === 0) return [];
  return tx
    .select({ userId: users.id, displayName: users.displayName, email: users.email })
    .from(users)
    .where(inArray(users.id, ids))
    .orderBy(asc(users.displayName));
}

async function withoutCoordinator(tx: TenantTransaction, date: string) {
  const rows = await tx
    .select({ cls: classGroups })
    .from(classGroups)
    .innerJoin(schoolYears, eq(schoolYears.id, classGroups.schoolYearId))
    .where(
      and(
        lte(schoolYears.startsOn, date),
        gte(schoolYears.endsOn, date),
        isNull(classGroups.coordinatorId),
      ),
    );
  return rows
    .map(({ cls }) => ({ classGroupId: cls.id, className: className(cls) }))
    .sort((a, b) => a.className.localeCompare(b.className, 'it'));
}
