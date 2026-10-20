import {
  attendanceEvents,
  enrollments,
  outOfClassActivities,
  students,
  type TenantTransaction,
} from '@registro/db';
import { type DayEvent, type OutOfClassSpan, parseClock } from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';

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
}

/** The standing acts of `date` that say where each student is: attendance, out of class. */
export async function presenceInputs(
  tx: TenantTransaction,
  studentIds: readonly string[],
  date: string,
): Promise<Map<string, DayActs>> {
  const result = new Map<string, DayActs>();
  for (const id of studentIds) result.set(id, { events: [], outOfClass: [] });
  if (studentIds.length === 0) return result;
  const events = await tx
    .select()
    .from(attendanceEvents)
    .where(
      and(
        inArray(attendanceEvents.studentId, [...studentIds]),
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
        inArray(outOfClassActivities.studentId, [...studentIds]),
        eq(outOfClassActivities.date, date),
        isNull(outOfClassActivities.cancelledAt),
      ),
    );
  for (const o of away)
    result
      .get(o.studentId)
      ?.outOfClass.push({ fromSlot: o.fromSlot, toSlot: o.toSlot, kind: o.kind });
  return result;
}
