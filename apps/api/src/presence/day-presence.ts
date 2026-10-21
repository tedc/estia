import {
  attendanceEvents,
  classGroups,
  disciplinaryMeasures,
  enrollments,
  exemptions,
  lessons,
  outOfClassActivities,
  religionChoices,
  standingPermissions,
  students,
  type TenantTransaction,
  teachings,
  timetableEntries,
} from '@registro/db';
import {
  addDays,
  type DayEvent,
  type ExemptionKind,
  entriesOn,
  formatClock,
  lessonDays,
  type OutOfClassSpan,
  parseClock,
  permissionAppliesOn,
  type ReligionChoice,
  type StandingPermissionKind,
  suspensionDays,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { lessonCalendar } from '../calendar/school-calendar';
import { tripHoursOfStudents } from '../trips/trip-days';

/** Students enrolled in a class on `date`, by name. */
export async function enrolledOn(tx: TenantTransaction, classGroupId: string, date: string) {
  return tx
    .select({ id: students.id, givenName: students.givenName, familyName: students.familyName })
    .from(enrollments)
    .innerJoin(students, eq(students.id, enrollments.studentId))
    .where(
      and(
        eq(enrollments.classGroupId, classGroupId),
        lte(enrollments.startsOn, date),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
      ),
    )
    .orderBy(asc(students.familyName), asc(students.givenName));
}

/** What the presence rules read for one student and day (packages/domain/src/presence.ts). */
export interface DayActs {
  events: DayEvent[];
  outOfClass: OutOfClassSpan[];
  religionChoice: ReligionChoice | null;
  exemptions: ExemptionKind[];
  permissions: { id: string; kind: StandingPermissionKind; clockTime: string }[];
  /** Away from lessons by a disciplinary suspension. */
  suspended: boolean;
}

/**
 * The standing acts of `date` that say where each student of a class is: attendance, out of
 * class, the religion choice of the class's year, exemptions and standing permissions that day.
 */
export async function presenceInputs(
  tx: TenantTransaction,
  classGroupId: string,
  studentIds: readonly string[],
  date: string,
): Promise<Map<string, DayActs>> {
  const result = new Map<string, DayActs>();
  for (const id of studentIds)
    result.set(id, {
      events: [],
      outOfClass: [],
      religionChoice: null,
      exemptions: [],
      permissions: [],
      suspended: false,
    });
  if (studentIds.length === 0) return result;
  const ids = [...studentIds];
  const choices = await tx
    .select({ studentId: religionChoices.studentId, choice: religionChoices.choice })
    .from(religionChoices)
    .innerJoin(classGroups, eq(classGroups.schoolYearId, religionChoices.schoolYearId))
    .where(
      and(
        eq(classGroups.id, classGroupId),
        inArray(religionChoices.studentId, ids),
        isNull(religionChoices.cancelledAt),
      ),
    );
  for (const c of choices) {
    const acts = result.get(c.studentId);
    if (acts) acts.religionChoice = c.choice;
  }
  const exempt = await tx
    .select()
    .from(exemptions)
    .where(
      and(
        inArray(exemptions.studentId, ids),
        lte(exemptions.startsOn, date),
        gte(exemptions.endsOn, date),
        isNull(exemptions.cancelledAt),
      ),
    );
  for (const e of exempt) result.get(e.studentId)?.exemptions.push(e.kind);
  const permitted = await tx
    .select()
    .from(standingPermissions)
    .where(
      and(inArray(standingPermissions.studentId, ids), isNull(standingPermissions.cancelledAt)),
    );
  for (const p of permitted.filter((p) => permissionAppliesOn(p, date)))
    result.get(p.studentId)?.permissions.push({
      id: p.id,
      kind: p.kind,
      clockTime: formatClock(parseClock(p.clockTime) as number),
    });
  const events = await tx
    .select()
    .from(attendanceEvents)
    .where(
      and(
        inArray(attendanceEvents.studentId, ids),
        eq(attendanceEvents.date, date),
        isNull(attendanceEvents.cancelledAt),
      ),
    );
  for (const e of events)
    result.get(e.studentId)?.events.push({
      kind: e.kind,
      slot: e.slot,
      clock: e.clockTime ? parseClock(e.clockTime) : null,
    });
  const away = await tx
    .select()
    .from(outOfClassActivities)
    .where(
      and(
        inArray(outOfClassActivities.studentId, ids),
        eq(outOfClassActivities.date, date),
        isNull(outOfClassActivities.cancelledAt),
      ),
    );
  for (const o of away)
    result
      .get(o.studentId)
      ?.outOfClass.push({ fromSlot: o.fromSlot, toSlot: o.toSlot, kind: o.kind });
  for (const id of await suspendedOn(tx, classGroupId, ids, date)) {
    const acts = result.get(id);
    if (acts) acts.suspended = true;
  }
  // Participants of an approved field trip: out of class but present.
  for (const t of await tripHoursOfStudents(tx, ids, date))
    result
      .get(t.studentId)
      ?.outOfClass.push({ fromSlot: t.fromSlot, toSlot: t.toSlot, kind: 'field_trip' });
  return result;
}

/**
 * The hour is a Catholic religion lesson of the class: a religion post in the timetable that
 * hour, or a lesson recorded that hour for the subject of a religion post of the class.
 */
export async function isReligionHour(
  tx: TenantTransaction,
  classGroupId: string,
  date: string,
  slot: number,
): Promise<boolean> {
  const entries = await tx
    .select({ entry: timetableEntries })
    .from(timetableEntries)
    .innerJoin(teachings, eq(teachings.id, timetableEntries.teachingId))
    .where(
      and(
        eq(timetableEntries.classGroupId, classGroupId),
        eq(timetableEntries.slot, slot),
        eq(teachings.kind, 'religion'),
      ),
    );
  if (
    entriesOn(
      entries.map((r) => r.entry),
      date,
    ).length > 0
  )
    return true;
  const recorded = await tx
    .select({ id: lessons.id })
    .from(lessons)
    .innerJoin(
      teachings,
      and(
        eq(teachings.classGroupId, lessons.classGroupId),
        eq(teachings.subjectId, lessons.subjectId),
        eq(teachings.kind, 'religion'),
      ),
    )
    .where(
      and(
        eq(lessons.classGroupId, classGroupId),
        eq(lessons.date, date),
        eq(lessons.slot, slot),
        isNull(lessons.cancelledAt),
      ),
    )
    .limit(1);
  return recorded.length > 0;
}

/**
 * Of these students, those a disciplinary suspension keeps away from lessons on `date`: its
 * days are lesson days of the class's calendar (calendar days when the year has none).
 */
export async function suspendedOn(
  tx: TenantTransaction,
  classGroupId: string,
  studentIds: readonly string[],
  date: string,
): Promise<string[]> {
  if (studentIds.length === 0) return [];
  const measures = await tx
    .select()
    .from(disciplinaryMeasures)
    .where(
      and(
        inArray(disciplinaryMeasures.studentId, [...studentIds]),
        eq(disciplinaryMeasures.kind, 'suspension'),
        lte(disciplinaryMeasures.startsOn, date),
        isNull(disciplinaryMeasures.cancelledAt),
      ),
    );
  if (measures.length === 0) return [];
  const [classGroup] = await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId));
  const calendar = classGroup
    ? await lessonCalendar(tx, classGroup.schoolYearId, classGroup)
    : null;
  return measures
    .filter((m) => {
      const days = calendar
        ? lessonDays(calendar)
        : Array.from({ length: 400 }, (_, i) => addDays(m.startsOn ?? date, i));
      return suspensionDays(m, days).includes(date);
    })
    .map((m) => m.studentId);
}
