import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CandidateDebt,
  CreatedResponse,
  CreateSupportCourse,
  CreateSupportSession,
  EnrollSupport,
  StudentSupport,
  SupportCourse,
  SupportCourseSummary,
  SupportOutcomeRequest,
} from '@registro/contracts';
import {
  classGroups,
  memberships,
  schoolYears,
  scrutinies,
  scrutinyDebts,
  students,
  supportAttendance,
  supportCourses,
  supportEnrollments,
  supportSessions,
  type TenantTransaction,
} from '@registro/db';
import {
  supportAttendance as attendanceOf,
  checkSupportCourse,
  checkSupportEnrollment,
  newId,
} from '@registro/domain';
import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  isAdmin,
  relationToStudent,
  requireAnyRole,
  STAFF_ROLES,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, conflict, forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { standingOptOuts } from './recovery-opt-out.service';

const REFUSALS = {
  subject_required: 'Corsi di recupero e sportelli riguardano una materia.',
  dates_out_of_order: 'La fine non può precedere l’inizio.',
  outside_school_year: 'Le date devono stare nell’anno scolastico.',
  course_cancelled: 'Il corso è annullato.',
  course_full: 'Il corso è al completo.',
  already_enrolled: 'Lo studente è già iscritto.',
  debt_of_other_subject: 'La carenza è di un’altra materia.',
  debt_opted_out: 'La famiglia ha dichiarato di non avvalersi del corso per questa carenza.',
} as const;

type Course = typeof supportCourses.$inferSelect;

/**
 * Recovery courses, help desks and enrichment: organised by the administration, held by a
 * teacher who keeps their register (sessions, attendance, outcome); the family sees its child's.
 */
@Injectable()
export class SupportService {
  constructor(private readonly actions: SchoolActions) {}

  create(ctx: SchoolContext, input: CreateSupportCourse): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('supportCourse');
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx
        .select()
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const check = checkSupportCourse(
        {
          kind: input.kind,
          subjectId: input.subjectId ?? null,
          startsOn: input.startsOn,
          endsOn: input.endsOn,
          capacity: input.capacity ?? null,
        },
        year,
      );
      if (!check.ok) throw badRequest(check.reason, REFUSALS[check.reason]);
      const teacher = await tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, input.teacherId),
            inArray(memberships.role, ['teacher', 'class_coordinator']),
          ),
        )
        .limit(1);
      if (teacher.length === 0)
        throw badRequest('not_a_teacher', 'Il corso lo tiene un docente della scuola.');
      await tx.insert(supportCourses).values({
        id,
        schoolId: ctx.schoolId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        subjectId: input.subjectId ?? null,
        title: input.title,
        teacherId: input.teacherId,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        capacity: input.capacity ?? null,
        createdBy: ctx.userId,
      });
      return {
        result: { id },
        record: { action: 'support_course.create', targetId: id, details: { ...input } },
      };
    });
  }

  cancel(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      await this.course(tx, id);
      await tx
        .update(supportCourses)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(supportCourses.id, id));
      return {
        result: { id },
        record: { action: 'support_course.cancel', targetId: id, details: input },
      };
    });
  }

  list(ctx: SchoolContext, schoolYearId?: string): Promise<SupportCourseSummary[]> {
    requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select()
        .from(supportCourses)
        .where(schoolYearId ? eq(supportCourses.schoolYearId, schoolYearId) : undefined)
        .orderBy(asc(supportCourses.startsOn), asc(supportCourses.title));
      const enrolled = rows.length
        ? await tx
            .select({ courseId: supportEnrollments.courseId })
            .from(supportEnrollments)
            .where(
              and(
                inArray(
                  supportEnrollments.courseId,
                  rows.map((r) => r.id),
                ),
                isNull(supportEnrollments.cancelledAt),
              ),
            )
        : [];
      return rows.map((r) => summaryOf(r, enrolled.filter((e) => e.courseId === r.id).length));
    });
  }

  get(ctx: SchoolContext, id: string): Promise<SupportCourse> {
    return this.actions.read(ctx, async (tx) => {
      const course = await this.course(tx, id);
      requireCourseStaff(ctx, course);
      const sessions = await tx
        .select()
        .from(supportSessions)
        .where(eq(supportSessions.courseId, id))
        .orderBy(asc(supportSessions.date), asc(supportSessions.createdAt));
      const enrollments = await tx
        .select({
          row: supportEnrollments,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(supportEnrollments)
        .innerJoin(students, eq(students.id, supportEnrollments.studentId))
        .where(eq(supportEnrollments.courseId, id))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const marks = await this.presentMarks(
        tx,
        enrollments.map((e) => e.row.id),
      );
      const standing = sessions.filter((s) => s.cancelledAt === null);
      return {
        ...summaryOf(course, enrollments.filter((e) => e.row.cancelledAt === null).length),
        sessions: sessions.map((s) => ({
          id: s.id,
          date: s.date,
          durationMinutes: s.durationMinutes,
          topic: s.topic,
          cancellation: cancellationOf(s),
        })),
        enrollments: enrollments.map(({ row, givenName, familyName }) => ({
          id: row.id,
          studentId: row.studentId,
          givenName,
          familyName,
          debtId: row.debtId,
          attendance: attendanceOf(standing, marks.get(row.id) ?? new Set()),
          outcome: row.outcome,
          outcomeNote: row.outcomeNote,
          cancellation: cancellationOf(row),
        })),
      };
    });
  }

  /** Students with a debt in the course's subject, from closed final scrutini of the year. */
  candidates(ctx: SchoolContext, id: string): Promise<CandidateDebt[]> {
    return this.actions.read(ctx, async (tx) => {
      const course = await this.course(tx, id);
      requireCourseStaff(ctx, course);
      if (course.subjectId === null) return [];
      const rows = await tx
        .select({ debt: scrutinyDebts, scrutiny: scrutinies, student: students })
        .from(scrutinyDebts)
        .innerJoin(scrutinies, eq(scrutinies.id, scrutinyDebts.scrutinyId))
        .innerJoin(students, eq(students.id, scrutinyDebts.studentId))
        .where(and(eq(scrutinyDebts.subjectId, course.subjectId), isNotNull(scrutinies.closedAt)))
        .orderBy(asc(students.familyName), asc(students.givenName));
      const enrolled = new Set(
        (
          await tx
            .select({ studentId: supportEnrollments.studentId })
            .from(supportEnrollments)
            .where(and(eq(supportEnrollments.courseId, id), isNull(supportEnrollments.cancelledAt)))
        ).map((e) => e.studentId),
      );
      const yearClasses = await this.classesOfYear(tx, course.schoolYearId);
      const open = rows.filter(
        (r) => yearClasses.has(r.scrutiny.classGroupId) && !enrolled.has(r.debt.studentId),
      );
      const optOuts = await standingOptOuts(
        tx,
        open.map((r) => r.debt.id),
      );
      return open.map((r) => {
        const optOut = optOuts.get(r.debt.id);
        return {
          debtId: r.debt.id,
          studentId: r.debt.studentId,
          givenName: r.student.givenName,
          familyName: r.student.familyName,
          classGroupId: r.scrutiny.classGroupId,
          grade: r.debt.grade,
          note: r.debt.note,
          optedOut: optOut !== undefined,
          optedOutOn: optOut?.declaredOn ?? null,
          optOutId: optOut?.id ?? null,
        };
      });
    });
  }

  enroll(ctx: SchoolContext, courseId: string, input: EnrollSupport): Promise<CreatedResponse> {
    const id = newId('supportEnrollment');
    return this.actions.write(ctx, async (tx) => {
      const [course] = await tx
        .select()
        .from(supportCourses)
        .where(eq(supportCourses.id, courseId))
        .for('update');
      if (!course) throw notFound('support_course_not_found', 'Corso inesistente.');
      // A help desk (sportello) is booked by the student, or a guardian, up to its capacity.
      const selfService = !isCourseStaff(ctx, course);
      if (selfService) {
        if (course.kind !== 'help_desk' || input.debtId)
          throw forbidden(
            'not_your_course',
            'Il corso lo gestiscono il suo docente e la segreteria.',
          );
        const relation = await relationToStudent(tx, ctx, input.studentId, todayInItaly());
        if (relation !== 'self' && relation !== 'guardian')
          throw forbidden(
            'not_your_student',
            'Puoi prenotare lo sportello solo per te o per tuo figlio.',
          );
      }
      const current = await tx
        .select({ studentId: supportEnrollments.studentId })
        .from(supportEnrollments)
        .where(
          and(eq(supportEnrollments.courseId, courseId), isNull(supportEnrollments.cancelledAt)),
        );
      let debt: typeof scrutinyDebts.$inferSelect | undefined;
      if (input.debtId) {
        [debt] = await tx.select().from(scrutinyDebts).where(eq(scrutinyDebts.id, input.debtId));
        if (!debt || debt.studentId !== input.studentId)
          throw badRequest('debt_not_of_student', 'La carenza non è di questo studente.');
      }
      const check = checkSupportEnrollment({
        course: {
          subjectId: course.subjectId,
          capacity: course.capacity,
          cancelled: course.cancelledAt !== null,
        },
        enrolled: current.length,
        alreadyEnrolled: current.some((c) => c.studentId === input.studentId),
        debt: debt
          ? {
              subjectId: debt.subjectId,
              optedOut: (await standingOptOuts(tx, [debt.id])).has(debt.id),
            }
          : null,
      });
      if (!check.ok) {
        if (selfService && check.reason === 'course_full')
          throw conflict('course_full', 'Lo sportello è al completo: scegline un altro.');
        throw unprocessable(check.reason, REFUSALS[check.reason]);
      }
      await tx.insert(supportEnrollments).values({
        id,
        schoolId: ctx.schoolId,
        courseId,
        studentId: input.studentId,
        debtId: input.debtId ?? null,
        enrolledBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'support_enrollment.create',
          targetId: id,
          details: { courseId, ...input },
        },
      };
    });
  }

  withdraw(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { course } = await this.enrollment(tx, id);
      requireCourseStaff(ctx, course);
      await tx
        .update(supportEnrollments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(supportEnrollments.id, id));
      return {
        result: { id },
        record: { action: 'support_enrollment.cancel', targetId: id, details: input },
      };
    });
  }

  /** A session with its attendance: every enrolled student is marked present or absent. */
  addSession(
    ctx: SchoolContext,
    courseId: string,
    input: CreateSupportSession,
  ): Promise<CreatedResponse> {
    const id = newId('supportSession');
    return this.actions.write(ctx, async (tx) => {
      const course = await this.course(tx, courseId);
      requireCourseTeacher(ctx, course);
      if (course.cancelledAt) throw unprocessable('course_cancelled', REFUSALS.course_cancelled);
      if (input.date < course.startsOn || input.date > course.endsOn)
        throw badRequest('outside_course', 'La data è fuori dal periodo del corso.');
      const enrolled = await tx
        .select({ id: supportEnrollments.id })
        .from(supportEnrollments)
        .where(
          and(eq(supportEnrollments.courseId, courseId), isNull(supportEnrollments.cancelledAt)),
        );
      const present = new Set(input.presentEnrollmentIds);
      if ([...present].some((p) => !enrolled.some((e) => e.id === p)))
        throw badRequest('not_enrolled', 'Uno studente indicato non è iscritto al corso.');
      await tx.insert(supportSessions).values({
        id,
        schoolId: ctx.schoolId,
        courseId,
        date: input.date,
        durationMinutes: input.durationMinutes,
        topic: input.topic,
        recordedBy: ctx.userId,
      });
      if (enrolled.length)
        await tx.insert(supportAttendance).values(
          enrolled.map((e) => ({
            schoolId: ctx.schoolId,
            sessionId: id,
            enrollmentId: e.id,
            present: present.has(e.id),
          })),
        );
      return {
        result: { id },
        record: {
          action: 'support_session.create',
          targetId: id,
          details: { courseId, date: input.date, present: present.size, enrolled: enrolled.length },
        },
      };
    });
  }

  cancelSession(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [session] = await tx.select().from(supportSessions).where(eq(supportSessions.id, id));
      if (!session) throw notFound('support_session_not_found', 'Incontro inesistente.');
      requireCourseStaff(ctx, await this.course(tx, session.courseId));
      await tx
        .update(supportSessions)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(supportSessions.id, id));
      return {
        result: { id },
        record: { action: 'support_session.cancel', targetId: id, details: input },
      };
    });
  }

  recordOutcome(
    ctx: SchoolContext,
    id: string,
    input: SupportOutcomeRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { enrollment, course } = await this.enrollment(tx, id);
      requireCourseTeacher(ctx, course);
      if (enrollment.cancelledAt)
        throw unprocessable('enrollment_cancelled', 'Lo studente si è ritirato.');
      if (enrollment.outcome) throw unprocessable('outcome_recorded', 'L’esito è già registrato.');
      await tx
        .update(supportEnrollments)
        .set({
          outcome: input.outcome,
          outcomeNote: input.note ?? null,
          outcomeBy: ctx.userId,
          outcomeAt: new Date(),
        })
        .where(eq(supportEnrollments.id, id));
      return {
        result: { id },
        record: { action: 'support_enrollment.outcome', targetId: id, details: input },
      };
    });
  }

  forStudent(ctx: SchoolContext, studentId: string): Promise<StudentSupport[]> {
    return this.actions.read(ctx, async (tx) => {
      await relationToStudent(tx, ctx, studentId, todayInItaly());
      const rows = await tx
        .select({ row: supportEnrollments, course: supportCourses })
        .from(supportEnrollments)
        .innerJoin(supportCourses, eq(supportCourses.id, supportEnrollments.courseId))
        .where(
          and(eq(supportEnrollments.studentId, studentId), isNull(supportEnrollments.cancelledAt)),
        )
        .orderBy(asc(supportCourses.startsOn));
      const sessions = rows.length
        ? await tx
            .select()
            .from(supportSessions)
            .where(
              and(
                inArray(
                  supportSessions.courseId,
                  rows.map((r) => r.course.id),
                ),
                isNull(supportSessions.cancelledAt),
              ),
            )
        : [];
      const marks = await this.presentMarks(
        tx,
        rows.map((r) => r.row.id),
      );
      return rows.map(({ row, course }) => ({
        enrollmentId: row.id,
        courseId: course.id,
        kind: course.kind,
        title: course.title,
        subjectId: course.subjectId,
        startsOn: course.startsOn,
        endsOn: course.endsOn,
        debtId: row.debtId,
        attendance: attendanceOf(
          sessions.filter((s) => s.courseId === course.id),
          marks.get(row.id) ?? new Set(),
        ),
        outcome: row.outcome,
        outcomeNote: row.outcomeNote,
      }));
    });
  }

  /** For each enrollment, the sessions it was present at. */
  private async presentMarks(tx: TenantTransaction, enrollmentIds: string[]) {
    const marks = new Map<string, Set<string>>();
    if (enrollmentIds.length === 0) return marks;
    const rows = await tx
      .select()
      .from(supportAttendance)
      .where(
        and(
          inArray(supportAttendance.enrollmentId, enrollmentIds),
          eq(supportAttendance.present, true),
        ),
      );
    for (const r of rows) {
      const set = marks.get(r.enrollmentId) ?? new Set<string>();
      set.add(r.sessionId);
      marks.set(r.enrollmentId, set);
    }
    return marks;
  }

  private async classesOfYear(tx: TenantTransaction, schoolYearId: string) {
    const rows = await tx
      .select({ id: classGroups.id })
      .from(classGroups)
      .where(eq(classGroups.schoolYearId, schoolYearId));
    return new Set(rows.map((r) => r.id));
  }

  private async course(tx: TenantTransaction, id: string): Promise<Course> {
    const [course] = await tx.select().from(supportCourses).where(eq(supportCourses.id, id));
    if (!course) throw notFound('support_course_not_found', 'Corso inesistente.');
    return course;
  }

  private async enrollment(tx: TenantTransaction, id: string) {
    const [row] = await tx
      .select({ enrollment: supportEnrollments, course: supportCourses })
      .from(supportEnrollments)
      .innerJoin(supportCourses, eq(supportCourses.id, supportEnrollments.courseId))
      .where(eq(supportEnrollments.id, id));
    if (!row) throw notFound('support_enrollment_not_found', 'Iscrizione inesistente.');
    return row;
  }
}

/** The administration and the course teacher. */
function isCourseStaff(ctx: SchoolContext, course: Course): boolean {
  return isAdmin(ctx) || course.teacherId === ctx.userId;
}

function requireCourseStaff(ctx: SchoolContext, course: Course) {
  if (isCourseStaff(ctx, course)) return;
  throw forbidden('not_your_course', 'Il corso lo gestiscono il suo docente e la segreteria.');
}

/** Only the course teacher keeps its register. */
function requireCourseTeacher(ctx: SchoolContext, course: Course) {
  if (course.teacherId === ctx.userId) return;
  throw forbidden('not_your_course', 'Il registro del corso lo tiene il suo docente.');
}

function summaryOf(row: Course, enrolled: number): SupportCourseSummary {
  return {
    id: row.id,
    schoolYearId: row.schoolYearId,
    kind: row.kind,
    subjectId: row.subjectId,
    title: row.title,
    teacherId: row.teacherId,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    capacity: row.capacity,
    enrolled,
    cancellation: cancellationOf(row),
  };
}
