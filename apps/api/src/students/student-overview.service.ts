import { Injectable } from '@nestjs/common';
import type { AttendanceValidityResponse, StudentOverview } from '@registro/contracts';
import {
  attendanceEvents,
  classGroups,
  grades,
  justifications,
  lessons,
  noteStudents,
  notes,
  students,
  subjects,
  type TenantTransaction,
} from '@registro/db';
import { attendanceValidity, weightedAverage } from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { classOfStudent, relationToStudent, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound } from '../common/api-errors';
import { cancellationOf } from '../register/cancellation';
import { toGrade } from '../register/register.service';
import type { SchoolContext } from '../school-context/school-context';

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
        attendance: visibleEvents.map((e) => ({
          id: e.id,
          studentId: e.studentId,
          date: e.date,
          kind: e.kind,
          slot: e.slot,
          minutes: e.minutes,
          justified: justifiedIds.has(e.id),
          cancellation: cancellationOf(e),
        })),
        validity: await this.validity(tx, classGroupId, events, accepted),
        notes: studentNotes,
      };
    });
  }

  /**
   * Minutes missed: a full-day absence costs the lessons the class actually had that day (the
   * register is the timetable); other events carry their minutes. Unknown without a monte ore.
   */
  private async validity(
    tx: TenantTransaction,
    classGroupId: string | null,
    events: (typeof attendanceEvents.$inferSelect)[],
    accepted: (typeof justifications.$inferSelect)[],
  ): Promise<AttendanceValidityResponse> {
    const standing = events.filter((e) => !e.cancelledAt);
    const [classGroup] = classGroupId
      ? await tx.select().from(classGroups).where(eq(classGroups.id, classGroupId))
      : [];
    const absenceDays = standing.filter((e) => e.kind === 'absence').map((e) => e.date);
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

    const derogated = new Set(
      accepted.filter((j) => j.acceptedAt && j.countsAsDerogation).map((j) => j.attendanceEventId),
    );
    const absentMinutes = standing.reduce((sum, e) => sum + minutesOf(e), 0);
    const derogatedMinutes = standing
      .filter((e) => derogated.has(e.id))
      .reduce((sum, e) => sum + minutesOf(e), 0);

    if (!classGroup?.annualMinutes) {
      return {
        status: 'unknown',
        allowedAbsentMinutes: null,
        countedAbsentMinutes: absentMinutes - derogatedMinutes,
        remainingMinutes: null,
      };
    }
    return attendanceValidity({
      annualMinutes: classGroup.annualMinutes,
      absentMinutes,
      derogatedMinutes,
    });
  }
}

function dedupe<T extends { id: string }>(rows: T[]): T[] {
  return [...new Map(rows.map((r) => [r.id, r])).values()];
}
