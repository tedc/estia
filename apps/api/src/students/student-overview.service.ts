import { Injectable } from '@nestjs/common';
import type {
  AttendanceValidityResponse,
  StudentLesson,
  StudentOverview,
} from '@registro/contracts';
import {
  attendanceEvents,
  enrollments,
  grades,
  homeworkAssignments,
  justifications,
  lessons,
  noteStudents,
  notes,
  students,
  studyGroupMembers,
  subjects,
} from '@registro/db';
import { weightedAverage } from '@registro/domain';
import { and, asc, eq, gte, inArray, isNull, lte, or } from 'drizzle-orm';
import { classOfStudent, relationToStudent, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound } from '../common/api-errors';
import { cancellationOf } from '../register/cancellation';
import { toAttendanceEvent, toGrade } from '../register/register.service';
import type { SchoolContext } from '../school-context/school-context';
import { gradeSettingsOf } from '../school-settings/school-settings.service';
import { yearValidity } from './validity';

const UNKNOWN: AttendanceValidityResponse = {
  status: 'unknown',
  allowedAbsentMinutes: null,
  countedAbsentMinutes: 0,
  remainingMinutes: null,
};

/**
 * One student's grades, averages, attendance, year validity and notes. Families and the student
 * see only what is visible to families and never cancelled entries; staff see everything.
 */
@Injectable()
export class StudentOverviewService {
  constructor(private readonly actions: SchoolActions) {}

  overview(ctx: SchoolContext, studentId: string): Promise<StudentOverview> {
    return this.actions.read(ctx, async (tx) => {
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, studentId, today);
      const family = relation === 'guardian' || relation === 'self';
      const [student] = await tx.select().from(students).where(eq(students.id, studentId));
      if (!student) throw notFound('student_not_found', 'Studente inesistente.');
      const classGroupId = await classOfStudent(tx, studentId, today);

      const gradeRows = (
        await tx
          .select()
          .from(grades)
          .where(eq(grades.studentId, studentId))
          .orderBy(asc(grades.date))
      )
        .filter((g) => !family || (g.visibleToFamily && !g.cancelledAt))
        .map(toGrade);

      const subjectRows = await tx.select({ id: subjects.id, name: subjects.name }).from(subjects);
      const averages = subjectRows
        .map((subject) => {
          const counted = gradeRows.filter((g) => g.subjectId === subject.id && !g.cancellation);
          return {
            subjectId: subject.id,
            subjectName: subject.name,
            average: weightedAverage(counted.map((g) => ({ value: g.value, weight: g.weight }))),
            gradeCount: counted.length,
          };
        })
        .filter((a) => a.gradeCount > 0);

      const events = await tx
        .select()
        .from(attendanceEvents)
        .where(eq(attendanceEvents.studentId, studentId));
      const visibleEvents = events.filter((e) => !family || !e.cancelledAt);
      const accepted = events.length
        ? await tx
            .select()
            .from(justifications)
            .where(
              and(
                inArray(
                  justifications.attendanceEventId,
                  events.map((e) => e.id),
                ),
                isNull(justifications.cancelledAt),
              ),
            )
        : [];
      const justifiedIds = new Set(accepted.map((j) => j.attendanceEventId));

      const noteRows = await tx
        .select({ note: notes })
        .from(notes)
        .leftJoin(noteStudents, eq(noteStudents.noteId, notes.id))
        .where(and(classGroupId ? eq(notes.classGroupId, classGroupId) : undefined))
        .orderBy(asc(notes.date));
      const links = noteRows.length
        ? await tx
            .select()
            .from(noteStudents)
            .where(
              inArray(
                noteStudents.noteId,
                noteRows.map((r) => r.note.id),
              ),
            )
        : [];
      const studentNotes = dedupe(noteRows.map((r) => r.note))
        .filter((n) => {
          const linked = links.filter((l) => l.noteId === n.id).map((l) => l.studentId);
          return linked.length === 0 || linked.includes(studentId);
        })
        .filter((n) => !family || (n.visibleToFamily && !n.cancelledAt))
        .map((n) => ({
          id: n.id,
          classGroupId: n.classGroupId,
          kind: n.kind,
          date: n.date,
          text: n.text,
          authorId: n.authorId,
          studentIds: links.filter((l) => l.noteId === n.id).map((l) => l.studentId),
          visibleToFamily: n.visibleToFamily,
          cancellation: cancellationOf(n),
        }));

      return {
        student: { id: student.id, givenName: student.givenName, familyName: student.familyName },
        classGroupId,
        grades: gradeRows,
        averages,
        attendance: visibleEvents.map((e) => toAttendanceEvent(e, justifiedIds.has(e.id))),
        validity: (await yearValidity(tx, classGroupId, [studentId])).get(studentId) ?? UNKNOWN,
        notes: studentNotes,
        passMark: (await gradeSettingsOf(tx)).passMark,
      };
    });
  }

  /**
   * What was done in the classes of a student between two dates: the lessons of the class and of
   * the student's own groups (a group they are not in, such as religion, stays out), with topic and
   * homework, never cancelled ones. For the student, their families and their teachers.
   */
  lessons(
    ctx: SchoolContext,
    studentId: string,
    from: string,
    to: string,
  ): Promise<StudentLesson[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const spans = await tx
        .select({ e: enrollments })
        .from(enrollments)
        .where(
          and(
            eq(enrollments.studentId, studentId),
            lte(enrollments.startsOn, to),
            or(isNull(enrollments.endsOn), gte(enrollments.endsOn, from)),
          ),
        );
      if (spans.length === 0) return [];
      const groups = new Set(
        (
          await tx
            .select({ studyGroupId: studyGroupMembers.studyGroupId })
            .from(studyGroupMembers)
            .where(
              inArray(
                studyGroupMembers.enrollmentId,
                spans.map((s) => s.e.id),
              ),
            )
        ).map((g) => g.studyGroupId),
      );
      const rows = await tx
        .select({ lesson: lessons, subjectName: subjects.name })
        .from(lessons)
        .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
        .where(
          and(
            inArray(
              lessons.classGroupId,
              spans.map((s) => s.e.classGroupId),
            ),
            gte(lessons.date, from),
            lte(lessons.date, to),
            isNull(lessons.cancelledAt),
          ),
        )
        .orderBy(asc(lessons.date), asc(lessons.slot));
      // A lesson counts for the student only while enrolled in that class, and in their groups.
      const mine = rows.filter(({ lesson }) => {
        const span = spans.find(
          (s) =>
            s.e.classGroupId === lesson.classGroupId &&
            s.e.startsOn <= lesson.date &&
            (s.e.endsOn === null || s.e.endsOn >= lesson.date),
        );
        return span && (lesson.studyGroupId === null || groups.has(lesson.studyGroupId));
      });
      const assignments = mine.length
        ? await tx
            .select()
            .from(homeworkAssignments)
            .where(
              and(
                inArray(
                  homeworkAssignments.lessonId,
                  mine.map((m) => m.lesson.id),
                ),
                isNull(homeworkAssignments.cancelledAt),
              ),
            )
            .orderBy(asc(homeworkAssignments.dueOn))
        : [];
      return mine.map(({ lesson, subjectName }) => ({
        id: lesson.id,
        date: lesson.date,
        slot: lesson.slot,
        subjectId: lesson.subjectId,
        subjectName,
        topic: lesson.topic,
        assignments: assignments
          .filter((a) => a.lessonId === lesson.id)
          .map((a) => ({ dueOn: a.dueOn, text: a.text })),
      }));
    });
  }
}

function dedupe<T extends { id: string }>(rows: T[]): T[] {
  return [...new Map(rows.map((r) => [r.id, r])).values()];
}
