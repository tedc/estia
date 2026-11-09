import { Injectable } from '@nestjs/common';
import type {
  ClassSubjectAbsences,
  ClassSubjectAbsencesQuery,
  StudentSubjectAbsences,
  SubjectAbsencesQuery,
} from '@registro/contracts';
import { attendanceEvents, enrollments, subjects, teachings } from '@registro/db';
import type { SubjectAbsences } from '@registro/domain';
import { and, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import {
  classOfStudent,
  isAdmin,
  isClassCoordinator,
  relationToStudent,
  teachesClass,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden } from '../common/api-errors';
import { standingJustifications } from '../register/justifications';
import type { SchoolContext } from '../school-context/school-context';
import { lastClassOf, rangeOf, subjectAbsenceCount } from './subject-absences';

const totals = (c: SubjectAbsences) => ({
  heldLessons: c.heldLessons,
  heldMinutes: c.heldMinutes,
  missedLessons: c.missedLessons,
  missedMinutes: c.missedMinutes,
  share: c.share,
});

/**
 * «Nelle mie ore» (REG-9): the absences of a student in the lessons of a subject. A teacher reads
 * the subjects they teach in the class; the coordinator, the presidenza and the office all of them.
 * Families do not read it here (their view of the absences is the overview).
 */
@Injectable()
export class SubjectAbsencesService {
  constructor(private readonly actions: SchoolActions) {}

  forStudent(
    ctx: SchoolContext,
    studentId: string,
    query: SubjectAbsencesQuery,
  ): Promise<StudentSubjectAbsences> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      if (relation !== 'admin' && relation !== 'teacher')
        throw forbidden('staff_only', 'Le assenze per materia le vedono i docenti e la scuola.');
      const classGroupId =
        (await classOfStudent(tx, studentId, today)) ?? (await lastClassOf(tx, studentId));
      if (!classGroupId)
        return {
          studentId,
          classGroupId: null,
          from: query.from ?? today,
          to: query.to ?? today,
          allSubjects: relation === 'admin',
          subjects: [],
        };
      const range = await rangeOf(tx, classGroupId, query);
      const all = isAdmin(ctx) || (await isClassCoordinator(tx, ctx, classGroupId, today));
      const mine = new Set(
        (
          await tx
            .select({ subjectId: teachings.subjectId })
            .from(teachings)
            .where(
              and(
                eq(teachings.teacherId, ctx.userId),
                eq(teachings.classGroupId, classGroupId),
                or(isNull(teachings.startsOn), lte(teachings.startsOn, range.to)),
                or(isNull(teachings.endsOn), gte(teachings.endsOn, range.from)),
              ),
            )
        ).map((t) => t.subjectId),
      );
      if (query.subjectId && !all && !mine.has(query.subjectId))
        throw forbidden('not_your_subject', 'Non insegni questa materia nella classe.');
      const count = (
        await subjectAbsenceCount(tx, classGroupId, [studentId], range, query.subjectId)
      ).byStudent.get(studentId) as Map<string, SubjectAbsences>;
      const visible = [...count.entries()].filter(([s]) => all || mine.has(s));
      const names = new Map(
        (await tx.select({ id: subjects.id, name: subjects.name }).from(subjects)).map((s) => [
          s.id,
          s.name,
        ]),
      );
      const eventIds = visible.flatMap(([, c]) => c.missed.map((m) => m.eventId));
      const justified = await standingJustifications(tx, eventIds);
      const permitted = new Set(
        eventIds.length
          ? (
              await tx
                .select({
                  id: attendanceEvents.id,
                  permission: attendanceEvents.standingPermissionId,
                })
                .from(attendanceEvents)
                .where(inArray(attendanceEvents.id, [...new Set(eventIds)]))
            )
              .filter((e) => e.permission !== null)
              .map((e) => e.id)
          : [],
      );
      return {
        studentId,
        classGroupId,
        ...range,
        allSubjects: all,
        subjects: visible
          .map(([subjectId, c]) => ({
            subjectId,
            subjectName: names.get(subjectId) ?? '',
            mine: mine.has(subjectId),
            ...totals(c),
            lessons: c.missed.map((m) => ({
              ...m,
              requiresJustification: !permitted.has(m.eventId),
              justified: justified.has(m.eventId),
            })),
          }))
          // The reader's own subjects first, then by name.
          .sort(
            (a, b) =>
              Number(b.mine) - Number(a.mine) || a.subjectName.localeCompare(b.subjectName, 'it'),
          ),
      };
    });
  }

  /** The count of every student of the class in one subject: the number on each name. */
  forClass(
    ctx: SchoolContext,
    classGroupId: string,
    query: ClassSubjectAbsencesQuery,
  ): Promise<ClassSubjectAbsences> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const allowed =
        isAdmin(ctx) ||
        (await isClassCoordinator(tx, ctx, classGroupId, today)) ||
        (await teachesClass(tx, ctx.userId, classGroupId, today, query.subjectId));
      if (!allowed) throw forbidden('not_your_subject', 'Non insegni questa materia nella classe.');
      const range = await rangeOf(tx, classGroupId, query);
      const studentIds = [
        ...new Set(
          (
            await tx
              .select({ studentId: enrollments.studentId })
              .from(enrollments)
              .where(
                and(
                  eq(enrollments.classGroupId, classGroupId),
                  lte(enrollments.startsOn, range.to),
                  or(isNull(enrollments.endsOn), gte(enrollments.endsOn, range.from)),
                ),
              )
          ).map((e) => e.studentId),
        ),
      ];
      const count = await subjectAbsenceCount(tx, classGroupId, studentIds, range, query.subjectId);
      return {
        classGroupId,
        subjectId: query.subjectId,
        ...range,
        students: studentIds.map((studentId) => {
          const c = count.byStudent.get(studentId)?.get(query.subjectId);
          return {
            studentId,
            ...(c
              ? totals(c)
              : {
                  heldLessons: 0,
                  heldMinutes: 0,
                  missedLessons: 0,
                  missedMinutes: 0,
                  share: null,
                }),
          };
        }),
      };
    });
  }
}
