import {
  attendanceEvents,
  classGroups,
  enrollments,
  lessons,
  outOfClassActivities,
  periods,
  schoolYears,
  studyGroupMembers,
  type TenantTransaction,
} from '@registro/db';
import {
  parseClock,
  type SubjectAbsences,
  type SubjectLessonInput,
  type SubjectStudentDay,
  subjectAbsences,
} from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { notFound, unprocessable } from '../common/api-errors';
import { subjectAbsenceOptionsOf } from '../school-settings/criteria';
import { bellTimesOn, campusOfClass } from '../timetable/day-hours';
import { tripHoursOfStudents } from '../trips/trip-days';

export interface DateRange {
  from: string;
  to: string;
}

/**
 * The dates of a count: the period of the scrutinio asked, the two dates asked, or else the
 * school year of the class.
 */
export async function rangeOf(
  tx: TenantTransaction,
  classGroupId: string,
  query: { periodId?: string; from?: string; to?: string },
): Promise<DateRange> {
  if (query.from && query.to) return { from: query.from, to: query.to };
  const [cls] = await tx
    .select({ schoolYearId: classGroups.schoolYearId })
    .from(classGroups)
    .where(eq(classGroups.id, classGroupId));
  if (!cls) throw notFound('class_not_found', 'Classe inesistente.');
  if (query.periodId) {
    const [period] = await tx.select().from(periods).where(eq(periods.id, query.periodId));
    if (!period) throw notFound('period_not_found', 'Periodo inesistente.');
    if (period.schoolYearId !== cls.schoolYearId)
      throw unprocessable('period_not_of_class_year', 'Il periodo non è dell’anno della classe.');
    return { from: period.startsOn, to: period.endsOn };
  }
  const [year] = await tx
    .select({ startsOn: schoolYears.startsOn, endsOn: schoolYears.endsOn })
    .from(schoolYears)
    .where(eq(schoolYears.id, cls.schoolYearId));
  if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
  return { from: year.startsOn, to: year.endsOn };
}

export interface AbsenceCount {
  /** By student, by subject. A subject without lessons held for the student is left out. */
  byStudent: Map<string, Map<string, SubjectAbsences>>;
}

/**
 * The absences of some students of a class in the lessons of its subjects (or of one), between
 * two dates, with the school's choice on lessons missed in part (REG-9). Read in a few queries:
 * the lessons of the class, the enrolments and groups, the acts of the students; out of class,
 * trips and bell times only on the days with an act.
 */
export async function subjectAbsenceCount(
  tx: TenantTransaction,
  classGroupId: string,
  studentIds: readonly string[],
  range: DateRange,
  subjectId?: string,
): Promise<AbsenceCount> {
  const byStudent = new Map<string, Map<string, SubjectAbsences>>();
  if (studentIds.length === 0) return { byStudent };
  const lessonRows = await tx
    .select()
    .from(lessons)
    .where(
      and(
        eq(lessons.classGroupId, classGroupId),
        gte(lessons.date, range.from),
        lte(lessons.date, range.to),
        isNull(lessons.cancelledAt),
        subjectId ? eq(lessons.subjectId, subjectId) : undefined,
      ),
    );
  const spans = await tx
    .select()
    .from(enrollments)
    .where(
      and(
        eq(enrollments.classGroupId, classGroupId),
        inArray(enrollments.studentId, [...studentIds]),
        lte(enrollments.startsOn, range.to),
        or(isNull(enrollments.endsOn), gte(enrollments.endsOn, range.from)),
      ),
    );
  const members = spans.length
    ? await tx
        .select()
        .from(studyGroupMembers)
        .where(
          inArray(
            studyGroupMembers.enrollmentId,
            spans.map((s) => s.id),
          ),
        )
    : [];
  const events = await tx
    .select()
    .from(attendanceEvents)
    .where(
      and(
        inArray(attendanceEvents.studentId, [...studentIds]),
        gte(attendanceEvents.date, range.from),
        lte(attendanceEvents.date, range.to),
        isNull(attendanceEvents.cancelledAt),
      ),
    );
  const away = events.length
    ? await tx
        .select()
        .from(outOfClassActivities)
        .where(
          and(
            inArray(outOfClassActivities.studentId, [...studentIds]),
            gte(outOfClassActivities.date, range.from),
            lte(outOfClassActivities.date, range.to),
            isNull(outOfClassActivities.cancelledAt),
          ),
        )
    : [];
  // Trips and bell times matter only on a day with a late entry or an early exit.
  const timedDays = [
    ...new Set(
      events.filter((e) => e.kind === 'late_entry' || e.kind === 'early_exit').map((e) => e.date),
    ),
  ];
  const campus = timedDays.length ? await campusOfClass(tx, classGroupId) : null;
  const startOf = new Map<string, number>();
  const trips = new Map<string, { studentId: string; fromSlot: number; toSlot: number }[]>();
  for (const date of timedDays) {
    for (const bell of await bellTimesOn(tx, date, campus))
      startOf.set(`${date}|${bell.slot}`, bell.start);
    trips.set(date, await tripHoursOfStudents(tx, studentIds, date));
  }
  const options = await subjectAbsenceOptionsOf(tx);

  const bySubject = new Map<string, SubjectLessonInput[]>();
  for (const l of lessonRows) {
    const list = bySubject.get(l.subjectId) ?? [];
    list.push({
      id: l.id,
      date: l.date,
      slot: l.slot,
      durationMinutes: l.durationMinutes,
      studyGroupId: l.studyGroupId,
      start: startOf.get(`${l.date}|${l.slot}`) ?? null,
    });
    bySubject.set(l.subjectId, list);
  }

  for (const studentId of studentIds) {
    const own = spans.filter((s) => s.studentId === studentId);
    const ownIds = new Set(own.map((s) => s.id));
    const days = new Map<string, SubjectStudentDay>();
    for (const e of events.filter((x) => x.studentId === studentId)) {
      const day = days.get(e.date) ?? { events: [], outOfClass: [] };
      days.set(e.date, {
        ...day,
        events: [
          ...day.events,
          {
            id: e.id,
            kind: e.kind,
            slot: e.slot,
            clock: e.clockTime ? parseClock(e.clockTime) : null,
          },
        ],
      });
    }
    for (const [date, day] of days) {
      const outOfClass = [
        ...away
          .filter((a) => a.studentId === studentId && a.date === date)
          .map((a) => ({ fromSlot: a.fromSlot, toSlot: a.toSlot })),
        ...(trips.get(date) ?? [])
          .filter((t) => t.studentId === studentId)
          .map((t) => ({ fromSlot: t.fromSlot, toSlot: t.toSlot })),
      ];
      days.set(date, { ...day, outOfClass });
    }
    const input = {
      enrolments: own.map((s) => ({ startsOn: s.startsOn, endsOn: s.endsOn })),
      groups: members.filter((m) => ownIds.has(m.enrollmentId)).map((m) => m.studyGroupId),
      days,
    };
    const result = new Map<string, SubjectAbsences>();
    for (const [subject, list] of bySubject) {
      const count = subjectAbsences(list, input, options);
      if (count.heldLessons > 0) result.set(subject, count);
    }
    byStudent.set(studentId, result);
  }
  return { byStudent };
}

/** The class a student is or was last enrolled in, for a count after leaving it. */
export async function lastClassOf(
  tx: TenantTransaction,
  studentId: string,
): Promise<string | null> {
  const rows = await tx
    .select({ classGroupId: enrollments.classGroupId, startsOn: enrollments.startsOn })
    .from(enrollments)
    .where(eq(enrollments.studentId, studentId));
  rows.sort((a, b) => b.startsOn.localeCompare(a.startsOn));
  return rows[0]?.classGroupId ?? null;
}
