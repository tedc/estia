import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  CreatedResponse,
  SetStudentAnnualMinutes,
  StudentAnnualMinutes,
} from '@registro/contracts';
import {
  classGroups,
  enrollments,
  schoolYears,
  studentAnnualMinutes,
  students,
  type TenantTransaction,
} from '@registro/db';
import { checkPersonalAnnualMinutes, newId, type PersonalMinutesError } from '@registro/domain';
import { and, asc, desc, eq } from 'drizzle-orm';
import { ADMIN_ROLES, requireAnyRole } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { personalMinutesPolicyOf } from '../school-settings/criteria';
import { annualMinutesOf } from './validity';

const MESSAGES: Record<PersonalMinutesError, string> = {
  not_positive: 'Il monte ore deve essere di almeno un minuto.',
  above_class_minutes: 'Il monte ore dello studente non può superare quello della classe.',
  reason_not_allowed: 'La scuola non ammette questo motivo per un monte ore personale.',
  reference_required: 'Indica l’atto che lo ha deciso (delibera, PEI, …).',
};

/**
 * A student's own monte ore for a school year (TT-2): set by the administration with the reason
 * and the act, never above the class one; the absence limit of the year is computed on it
 * (`yearValidity`). An act: a change is a new entry, a mistaken one is cancelled with a reason.
 */
@Injectable()
export class StudentAnnualMinutesService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext, studentId: string): Promise<StudentAnnualMinutes[]> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.read(ctx, async (tx) => {
      await studentOf(tx, studentId);
      const rows = await tx
        .select()
        .from(studentAnnualMinutes)
        .where(eq(studentAnnualMinutes.studentId, studentId))
        .orderBy(desc(studentAnnualMinutes.createdAt), desc(studentAnnualMinutes.id));
      const inForce = new Set<string>();
      const years = new Set<string>();
      for (const r of rows)
        if (!r.cancelledAt && !years.has(r.schoolYearId)) {
          years.add(r.schoolYearId);
          inForce.add(r.id);
        }
      return rows.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        schoolYearId: r.schoolYearId,
        annualMinutes: r.annualMinutes,
        reason: r.reason,
        reference: r.reference,
        recordedBy: r.recordedBy,
        recordedAt: r.createdAt.toISOString(),
        inForce: inForce.has(r.id),
        cancellation: cancellationOf(r),
      }));
    });
  }

  set(
    ctx: SchoolContext,
    studentId: string,
    input: SetStudentAnnualMinutes,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('studentAnnualMinutes');
    return this.actions.write(ctx, async (tx) => {
      await studentOf(tx, studentId);
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const classGroup = await classInYear(tx, studentId, input.schoolYearId);
      const classMinutes = classGroup ? (await annualMinutesOf(tx, classGroup)).minutes : null;
      const reference = input.reference?.trim() || null;
      const checked = checkPersonalAnnualMinutes(
        { annualMinutes: input.annualMinutes, reason: input.reason, reference },
        classMinutes,
        await personalMinutesPolicyOf(tx),
      );
      if (!checked.ok) throw badRequest(checked.error, MESSAGES[checked.error]);
      await tx.insert(studentAnnualMinutes).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        schoolYearId: input.schoolYearId,
        annualMinutes: input.annualMinutes,
        reason: input.reason,
        reference,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'student.annual_minutes.set',
          targetId: id,
          details: {
            studentId,
            schoolYearId: input.schoolYearId,
            annualMinutes: input.annualMinutes,
            classMinutes,
            reason: input.reason,
            reference,
          },
        },
      };
    });
  }

  cancel(
    ctx: SchoolContext,
    studentId: string,
    entryId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(studentAnnualMinutes)
        .where(
          and(eq(studentAnnualMinutes.id, entryId), eq(studentAnnualMinutes.studentId, studentId)),
        );
      if (!row) throw notFound('annual_minutes_not_found', 'Monte ore personale inesistente.');
      if (row.cancelledAt)
        throw unprocessable('already_cancelled', 'Il monte ore personale è già annullato.');
      await tx
        .update(studentAnnualMinutes)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentAnnualMinutes.id, entryId));
      return {
        result: { id: entryId },
        record: {
          action: 'student.annual_minutes.cancel',
          targetId: entryId,
          details: { studentId, reason: input.reason },
        },
      };
    });
  }
}

async function studentOf(tx: TenantTransaction, studentId: string) {
  const [student] = await tx
    .select({ id: students.id })
    .from(students)
    .where(eq(students.id, studentId));
  if (!student) throw notFound('student_not_found', 'Studente inesistente.');
  return student;
}

/** The student's class in the school year: the latest enrollment of the year. */
async function classInYear(tx: TenantTransaction, studentId: string, schoolYearId: string) {
  const [row] = await tx
    .select({ classGroup: classGroups })
    .from(enrollments)
    .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
    .where(and(eq(enrollments.studentId, studentId), eq(classGroups.schoolYearId, schoolYearId)))
    .orderBy(desc(enrollments.startsOn), asc(enrollments.createdAt));
  return row?.classGroup ?? null;
}
