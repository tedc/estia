import { Injectable } from '@nestjs/common';
import type { PendingJustification, StudentAtRisk, TodayResponse } from '@registro/contracts';
import {
  attendanceEvents,
  classEvents,
  classGroups,
  enrollments,
  grades,
  justifications,
  lessonSignatures,
  lessons,
  periods,
  schoolYears,
  students,
  subjects,
  substitutions,
  type TenantTransaction,
  teachings,
  timetableEntries,
} from '@registro/db';
import {
  absenceCovers,
  type ExpectedHour,
  entriesOn,
  inRegister,
  isValidOn,
  type JustificationMotive,
  studentRiskReasons,
  suggestsDerogation,
  unsignedHours,
  weightedAverage,
} from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classDayStatus } from '../calendar/school-calendar';
import { requireAnyRole, STAFF_ROLES, teachingsOn, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { absencesOn } from '../cover/cover.service';
import { paperSignedHours } from '../paper-register/paper-hours';
import type { SchoolContext } from '../school-context/school-context';
import { coverOptionsOf, studentAthleteOptionsOf } from '../school-settings/criteria';
import { gradeSettingsOf } from '../school-settings/school-settings.service';
import { yearValidity } from '../students/validity';
import { tripCompanionAbsences, tripHoursOfClasses } from '../trips/trip-days';

type Post = Awaited<ReturnType<typeof teachingsOn>>[number];

/**
 * The teacher cockpit: for today, what is still to do in the classes of the signed-in teacher.
 * Built only from their valid teaching posts, so it never shows a class they do not teach.
 */
@Injectable()
export class TodayService {
  constructor(private readonly actions: SchoolActions) {}

  today(ctx: SchoolContext, date: string = todayInItaly()): Promise<TodayResponse> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const posts = await teachingsOn(tx, ctx.userId, date);
      // Hours the teacher covers today for an absent colleague (supplenze).
      const given = await tx
        .select({
          classGroupId: substitutions.classGroupId,
          subjectId: teachings.subjectId,
          slot: substitutions.slot,
          kind: substitutions.kind,
          movedSlot: substitutions.movedSlot,
        })
        .from(substitutions)
        .innerJoin(teachings, eq(teachings.id, substitutions.teachingId))
        .where(
          and(
            eq(substitutions.substituteId, ctx.userId),
            eq(substitutions.date, date),
            isNull(substitutions.cancelledAt),
          ),
        );
      const covering = await this.anticipatedSubjects(tx, posts, given, date);
      if (posts.length === 0 && covering.length === 0)
        return {
          date,
          unsignedHours: [],
          pendingJustifications: [],
          studentsAtRisk: [],
          classesWithoutLessons: [],
        };
      const classIds = [...new Set(posts.map((p) => p.classGroupId))];
      const subjectIds = [
        ...new Set([...posts.map((p) => p.subjectId), ...covering.map((c) => c.subjectId)]),
      ];
      const namedClassIds = [...new Set([...classIds, ...covering.map((c) => c.classGroupId)])];
      const named = await tx
        .select()
        .from(classGroups)
        .where(inArray(classGroups.id, namedClassIds));
      const classRows = named.filter((c) => classIds.includes(c.id));
      const subjectRows = await tx
        .select({ id: subjects.id, name: subjects.name })
        .from(subjects)
        .where(inArray(subjects.id, subjectIds));
      const className = (id: string) => {
        const row = named.find((c) => c.id === id);
        return row ? `${row.level}ª ${row.section}` : id;
      };
      const subjectName = (id: string) => subjectRows.find((s) => s.id === id)?.name ?? id;

      // Holidays, closures and suspensions of the school calendar: nothing to sign there.
      const classesWithoutLessons: TodayResponse['classesWithoutLessons'] = [];
      for (const row of classRows) {
        const status = await classDayStatus(tx, row, date);
        if (!status.lessonDay)
          classesWithoutLessons.push({
            classGroupId: row.id,
            className: className(row.id),
            reason: status.reason,
            name: status.name,
          });
      }
      // My absences, and the hours I accompany a trip: someone else covers my classes then.
      const myAbsences = [
        ...(await absencesOn(tx, date)),
        ...(await tripCompanionAbsences(tx, date)),
      ].filter((a) => a.userId === ctx.userId);
      // A class on a field trip: nothing to sign in the hours it takes (the whole day, or some).
      const trips = await tripHoursOfClasses(tx, classIds, date);
      for (const [classGroupId, trip] of trips)
        if (trip.wholeDay && !classesWithoutLessons.some((c) => c.classGroupId === classGroupId))
          classesWithoutLessons.push({
            classGroupId,
            className: className(classGroupId),
            reason: 'field_trip',
            name: trip.title,
          });
      const closed = new Set(classesWithoutLessons.map((c) => c.classGroupId));
      // A class assembly or a strike recorded in the class register: those hours have no lesson.
      const stops = classIds.length
        ? await tx
            .select({
              classGroupId: classEvents.classGroupId,
              fromSlot: classEvents.fromSlot,
              toSlot: classEvents.toSlot,
            })
            .from(classEvents)
            .where(
              and(
                inArray(classEvents.classGroupId, classIds),
                eq(classEvents.date, date),
                // A late entry or an early exit (SUB-6): the class is not there, nothing to sign.
                inArray(classEvents.kind, ['class_assembly', 'strike', 'late_entry', 'early_exit']),
                isNull(classEvents.cancelledAt),
              ),
            )
        : [];
      const stopped = (classGroupId: string, slot: number | null) =>
        stops.some(
          (e) =>
            e.classGroupId === classGroupId &&
            (e.fromSlot === null ||
              (slot !== null && slot >= e.fromSlot && slot <= (e.toSlot ?? e.fromSlot))),
        );
      const expected = (
        await this.expectedHours(
          tx,
          posts.filter((p) => !closed.has(p.classGroupId)),
          date,
        )
      ).filter((hour) => {
        const trip = trips.get(hour.classGroupId);
        if (trip && hour.slot !== null && hour.slot >= trip.fromSlot && hour.slot <= trip.toSlot)
          return false;
        if (stopped(hour.classGroupId, hour.slot)) return false;
        // Absent that hour (staff absences): someone else covers it.
        return !myAbsences.some((a) => absenceCovers(a, date, hour.slot ?? 1));
      });
      const signed = await tx
        .select({
          classGroupId: lessons.classGroupId,
          subjectId: lessons.subjectId,
          slot: lessons.slot,
        })
        .from(lessons)
        .innerJoin(lessonSignatures, eq(lessonSignatures.lessonId, lessons.id))
        .where(
          and(
            eq(lessons.date, date),
            isNull(lessons.cancelledAt),
            eq(lessonSignatures.teacherId, ctx.userId),
            isNull(lessonSignatures.cancelledAt),
          ),
        );

      // The hours signed on the day's sheet are done; with paper only the register does not ask
      // (HYB-11): the teacher can still sign in the register.
      const paper = await paperSignedHours(tx, { from: date, to: date, teacherId: ctx.userId });

      return {
        date,
        unsignedHours: unsignedHours(
          // Substitutions follow their own choice (SUB-7).
          [...(inRegister(paper.channel) ? expected : []), ...covering],
          // A substitute may do their own subject: any lesson of mine in a covered hour counts.
          [
            ...signed,
            ...paper.hours,
            ...covering
              .filter((c) =>
                signed.some((s) => s.classGroupId === c.classGroupId && s.slot === c.slot),
              )
              .map((c) => ({ classGroupId: c.classGroupId, subjectId: c.subjectId, slot: c.slot })),
          ],
        ).map((hour) => ({
          ...hour,
          className: className(hour.classGroupId),
          subjectName: subjectName(hour.subjectId),
          basis: covering.some(
            (c) =>
              c.classGroupId === hour.classGroupId &&
              c.subjectId === hour.subjectId &&
              c.slot === hour.slot,
          )
            ? ('substitution' as const)
            : hour.slot === null
              ? ('teaching' as const)
              : ('timetable' as const),
        })),
        pendingJustifications: await this.pendingJustifications(tx, classIds),
        studentsAtRisk: await this.studentsAtRisk(tx, posts, classRows, date, subjectName),
        classesWithoutLessons,
      };
    });
  }

  /**
   * In an hour they anticipate (SUB-8), who anticipates signs their own subject (the lesson that
   * moved), unless the school chose they sign as the substitute: the hour to sign says which.
   */
  private async anticipatedSubjects(
    tx: TenantTransaction,
    posts: Post[],
    given: {
      classGroupId: string;
      subjectId: string;
      slot: number;
      kind: string;
      movedSlot: number | null;
    }[],
    date: string,
  ): Promise<{ classGroupId: string; subjectId: string; slot: number }[]> {
    const plain = given.map(({ classGroupId, subjectId, slot }) => ({
      classGroupId,
      subjectId,
      slot,
    }));
    if (!given.some((g) => g.kind === 'anticipation')) return plain;
    if ((await coverOptionsOf(tx)).anticipationSignature !== 'own_subject') return plain;
    const own = await this.expectedHours(tx, posts, date);
    return given.map((g) => {
      if (g.kind !== 'anticipation')
        return { classGroupId: g.classGroupId, subjectId: g.subjectId, slot: g.slot };
      const moved =
        own.find((h) => h.classGroupId === g.classGroupId && h.slot === g.movedSlot)?.subjectId ??
        posts.find((p) => p.classGroupId === g.classGroupId && p.kind !== 'support')?.subjectId ??
        g.subjectId;
      return { classGroupId: g.classGroupId, subjectId: moved, slot: g.slot };
    });
  }

  /**
   * With a weekly timetable valid today, the exact hours of the teacher's posts on today's
   * weekday. For a class without one, one lesson per teaching post (any hour).
   */
  private async expectedHours(
    tx: TenantTransaction,
    posts: Post[],
    date: string,
  ): Promise<ExpectedHour[]> {
    const classIds = [...new Set(posts.map((p) => p.classGroupId))];
    const entries = await tx
      .select()
      .from(timetableEntries)
      .where(inArray(timetableEntries.classGroupId, classIds));
    const withTimetable = new Set(
      entries.filter((e) => isValidOn(e, date)).map((e) => e.classGroupId),
    );
    const today = entriesOn(entries, date);
    return posts.flatMap((p): ExpectedHour[] =>
      withTimetable.has(p.classGroupId)
        ? today
            .filter((e) => e.teachingId === p.id)
            .map((e) => ({ classGroupId: p.classGroupId, subjectId: p.subjectId, slot: e.slot }))
        : [{ classGroupId: p.classGroupId, subjectId: p.subjectId, slot: null }],
    );
  }

  /** Justifications written by families and not yet accepted, in the teacher's classes. */
  private async pendingJustifications(
    tx: TenantTransaction,
    classIds: string[],
  ): Promise<PendingJustification[]> {
    const rows = await tx
      .select({
        justification: justifications,
        event: attendanceEvents,
        student: { givenName: students.givenName, familyName: students.familyName },
        classGroupId: enrollments.classGroupId,
      })
      .from(justifications)
      .innerJoin(attendanceEvents, eq(attendanceEvents.id, justifications.attendanceEventId))
      .innerJoin(students, eq(students.id, attendanceEvents.studentId))
      .innerJoin(
        enrollments,
        and(
          eq(enrollments.studentId, attendanceEvents.studentId),
          inArray(enrollments.classGroupId, classIds),
          lte(enrollments.startsOn, attendanceEvents.date),
          or(isNull(enrollments.endsOn), gte(enrollments.endsOn, attendanceEvents.date)),
        ),
      )
      .where(
        and(
          isNull(justifications.acceptedAt),
          isNull(justifications.cancelledAt),
          isNull(attendanceEvents.cancelledAt),
        ),
      )
      .orderBy(asc(attendanceEvents.date));
    const options = await studentAthleteOptionsOf(tx);
    return rows.map((r) => ({
      justificationId: r.justification.id,
      attendanceEventId: r.event.id,
      studentId: r.event.studentId,
      givenName: r.student.givenName,
      familyName: r.student.familyName,
      classGroupId: r.classGroupId,
      eventDate: r.event.date,
      eventKind: r.event.kind,
      reason: r.justification.reason,
      motive: r.justification.motive,
      suggestsDerogation: suggestsDerogation(
        r.justification.motive as JustificationMotive | null,
        options,
      ),
      justifiedAt: r.justification.createdAt.toISOString(),
    }));
  }

  /**
   * Students of the teacher's classes whose year is at risk, or whose average in a subject the
   * teacher teaches there is insufficient in the current period (the school year if none).
   */
  private async studentsAtRisk(
    tx: TenantTransaction,
    posts: Post[],
    classRows: (typeof classGroups.$inferSelect)[],
    date: string,
    subjectName: (id: string) => string,
  ): Promise<StudentAtRisk[]> {
    const result: StudentAtRisk[] = [];
    // The school's pass mark for averages (`POST /school/grade-settings`), 6 by default.
    const grading = await gradeSettingsOf(tx);
    for (const classGroup of classRows) {
      const enrolled = await tx
        .select({ id: students.id, givenName: students.givenName, familyName: students.familyName })
        .from(enrollments)
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .where(
          and(
            eq(enrollments.classGroupId, classGroup.id),
            lte(enrollments.startsOn, date),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, date)),
          ),
        )
        .orderBy(asc(students.familyName), asc(students.givenName));
      if (enrolled.length === 0) continue;
      const studentIds = enrolled.map((s) => s.id);
      const validity = await yearValidity(tx, classGroup.id, studentIds);
      const range = await this.gradingRange(tx, classGroup.schoolYearId, date);
      const taught = [
        ...new Set(posts.filter((p) => p.classGroupId === classGroup.id).map((p) => p.subjectId)),
      ];
      const gradeRows = await tx
        .select({
          studentId: grades.studentId,
          subjectId: grades.subjectId,
          value: grades.value,
          weight: grades.weight,
        })
        .from(grades)
        .where(
          and(
            inArray(grades.studentId, studentIds),
            inArray(grades.subjectId, taught),
            gte(grades.date, range.from),
            lte(grades.date, range.to),
            isNull(grades.cancelledAt),
          ),
        );
      for (const student of enrolled) {
        const averages = taught.map((subjectId) => ({
          subjectId,
          average: weightedAverage(
            gradeRows
              .filter((g) => g.studentId === student.id && g.subjectId === subjectId)
              .map((g) => ({ value: Number(g.value), weight: Number(g.weight) })),
          ),
        }));
        const reasons = studentRiskReasons(
          { validity: validity.get(student.id)?.status ?? 'unknown', averages },
          grading,
        );
        if (reasons.length === 0) continue;
        result.push({
          studentId: student.id,
          givenName: student.givenName,
          familyName: student.familyName,
          classGroupId: classGroup.id,
          reasons: reasons.map((r) =>
            r.kind === 'low_average' ? { ...r, subjectName: subjectName(r.subjectId) } : r,
          ),
        });
      }
    }
    return result;
  }

  private async gradingRange(tx: TenantTransaction, schoolYearId: string, date: string) {
    const [period] = await tx
      .select({ from: periods.startsOn, to: periods.endsOn })
      .from(periods)
      .where(
        and(
          eq(periods.schoolYearId, schoolYearId),
          lte(periods.startsOn, date),
          gte(periods.endsOn, date),
        ),
      );
    if (period) return period;
    const [year] = await tx
      .select({ from: schoolYears.startsOn, to: schoolYears.endsOn })
      .from(schoolYears)
      .where(eq(schoolYears.id, schoolYearId));
    return year ?? { from: date, to: date };
  }
}
