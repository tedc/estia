import type { AttendanceValidityResponse } from '@registro/contracts';
import {
  attendanceEvents,
  classGroups,
  justifications,
  lessons,
  schoolYears,
  standingPermissions,
  type TenantTransaction,
  timetableEntries,
} from '@registro/db';
import {
  annualMinutesFromCalendar,
  annualMinutesFromTimetable,
  attendanceValidity,
  effectiveAnnualMinutes,
} from '@registro/domain';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { calendarSettings, lessonCalendar } from '../calendar/school-calendar';
import { todayInItaly } from '../common/access';
import { attendanceOptionsOf } from '../school-settings/criteria';
import { personalMinutesOf } from './personal-minutes';
import { lateWithdrawals } from './withdrawals';

/**
 * Year validity (DPR 122/2009, art. 14, c. 7) of some students of one class, in one pass.
 * Minutes missed: a full-day absence costs the lessons the class actually had that day (the
 * register is the timetable); other events carry their minutes. Unknown without a monte ore.
 * The monte ore is the student's own when the administration set one (TT-2), else the class one.
 * «At risk» from the share of the allowed absences the school chose (`RISK` in `criteria.ts`).
 */
export async function yearValidity(
  tx: TenantTransaction,
  classGroupId: string | null,
  studentIds: readonly string[],
): Promise<Map<string, AttendanceValidityResponse>> {
  const result = new Map<string, AttendanceValidityResponse>();
  if (studentIds.length === 0) return result;
  const events = await tx
    .select()
    .from(attendanceEvents)
    .where(
      and(
        inArray(attendanceEvents.studentId, [...studentIds]),
        isNull(attendanceEvents.cancelledAt),
      ),
    );
  const derogated = new Set(
    events.length
      ? (
          await tx
            .select({ eventId: justifications.attendanceEventId })
            .from(justifications)
            .where(
              and(
                inArray(
                  justifications.attendanceEventId,
                  events.map((e) => e.id),
                ),
                isNull(justifications.cancelledAt),
                isNotNull(justifications.acceptedAt),
                eq(justifications.countsAsDerogation, true),
              ),
            )
        ).map((j) => j.eventId)
      : [],
  );
  // Events under a standing permission the presidenza marked as covered by the derogations.
  const permitted = events.filter((e) => e.standingPermissionId);
  if (permitted.length > 0) {
    const covering = await tx
      .select({ id: standingPermissions.id })
      .from(standingPermissions)
      .where(
        and(
          inArray(standingPermissions.id, [
            ...new Set(permitted.map((e) => e.standingPermissionId as string)),
          ]),
          eq(standingPermissions.countsAsDerogation, true),
        ),
      );
    const derogating = new Set(covering.map((c) => c.id));
    for (const e of permitted)
      if (derogating.has(e.standingPermissionId as string)) derogated.add(e.id);
  }
  const [classGroup] = classGroupId
    ? await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId))
    : [];
  const absenceDays = [...new Set(events.filter((e) => e.kind === 'absence').map((e) => e.date))];
  const dayLessons =
    classGroupId && absenceDays.length
      ? await tx
          .select({ date: lessons.date, minutes: lessons.durationMinutes })
          .from(lessons)
          .where(
            and(
              eq(lessons.classGroupId, classGroupId),
              inArray(lessons.date, absenceDays),
              isNull(lessons.cancelledAt),
            ),
          )
      : [];
  const minutesOf = (e: (typeof events)[number]) =>
    e.kind === 'absence'
      ? dayLessons.filter((l) => l.date === e.date).reduce((sum, l) => sum + l.minutes, 0)
      : (e.minutes ?? 0);
  const classMinutes = classGroup ? (await annualMinutesOf(tx, classGroup)).minutes : null;
  // A student's own monte ore of the year (TT-2), never above the class one.
  const personal = classGroup
    ? await personalMinutesOf(tx, classGroup.schoolYearId, studentIds)
    : new Map<string, number>();
  // From which share of the allowed absences the school warns: its choice, 0.8 by default.
  const options = await attendanceOptionsOf(tx);
  // Withdrawn after 15 March: the year is not valid, whatever was recorded before (SEG-3).
  const withdrawn = classGroupId
    ? await lateWithdrawals(tx, classGroupId, studentIds)
    : new Map<string, string>();

  for (const studentId of studentIds) {
    const own = events.filter((e) => e.studentId === studentId);
    const absentMinutes = own.reduce((sum, e) => sum + minutesOf(e), 0);
    const derogatedMinutes = own
      .filter((e) => derogated.has(e.id))
      .reduce((sum, e) => sum + minutesOf(e), 0);
    const { minutes: annualMinutes, source } = effectiveAnnualMinutes(
      classMinutes,
      personal.get(studentId) ?? null,
    );
    const validity: AttendanceValidityResponse = {
      ...(annualMinutes
        ? attendanceValidity({ annualMinutes, absentMinutes, derogatedMinutes }, options)
        : {
            status: 'unknown',
            allowedAbsentMinutes: null,
            countedAbsentMinutes: absentMinutes - derogatedMinutes,
            remainingMinutes: null,
          }),
      annualMinutes: annualMinutes || null,
      annualMinutesSource: source,
    };
    result.set(
      studentId,
      withdrawn.has(studentId)
        ? {
            ...validity,
            status: 'over_limit',
            remainingMinutes: validity.remainingMinutes === null ? null : 0,
            withdrawnOn: withdrawn.get(studentId) as string,
          }
        : validity,
    );
  }
  return result;
}

export interface AnnualMinutes {
  minutes: number | null;
  source: 'timetable' | 'calendar' | 'class' | 'none';
}

/**
 * The annual timetable (monte ore) of a class. With the school's basis `calendar` and the lesson
 * dates of the year set: the timetable of every lesson day of the class calendar (holidays,
 * closures of the school, of its campus and its own excluded). Otherwise weekly timetable valid
 * on the reference date (today, kept inside the school year) × 33. Without a timetable, the number
 * typed for the class.
 */
export async function annualMinutesOf(
  tx: TenantTransaction,
  classGroup: typeof classGroups.$inferSelect,
  on: string = todayInItaly(),
): Promise<AnnualMinutes> {
  const [year] = await tx
    .select({ startsOn: schoolYears.startsOn, endsOn: schoolYears.endsOn })
    .from(schoolYears)
    .where(eq(schoolYears.id, classGroup.schoolYearId));
  const reference = year ? clamp(on, year.startsOn, year.endsOn) : on;
  const entries = await tx
    .select()
    .from(timetableEntries)
    .where(eq(timetableEntries.classGroupId, classGroup.id));
  if ((await calendarSettings(tx)).annualMinutesBasis === 'calendar') {
    const calendar = await lessonCalendar(tx, classGroup.schoolYearId, classGroup);
    const fromCalendar = calendar ? annualMinutesFromCalendar(entries, calendar) : null;
    if (fromCalendar !== null) return { minutes: fromCalendar, source: 'calendar' };
  }
  const fromTimetable = annualMinutesFromTimetable(entries, reference);
  if (fromTimetable !== null) return { minutes: fromTimetable, source: 'timetable' };
  if (classGroup.annualMinutes) return { minutes: classGroup.annualMinutes, source: 'class' };
  return { minutes: null, source: 'none' };
}

function clamp(date: string, from: string, to: string): string {
  return date < from ? from : date > to ? to : date;
}
