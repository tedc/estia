import { Injectable } from '@nestjs/common';
import type {
  CreatedResponse,
  CreateStudentPlan,
  PlanMeasures,
  PlanTemplates,
  StudentPlan,
  StudentPlanVersion,
} from '@registro/contracts';
import { schoolYears, studentPlans, subjects, type TenantTransaction, users } from '@registro/db';
import {
  checkPlanMeasures,
  checkPlanSections,
  measuresInForce,
  newId,
  nextPlanVersion,
  PLAN_SECTIONS,
  type PlanAccess,
  type PlanMeasure,
  planAccess,
} from '@registro/domain';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { relationToStudent, requireAnyRole, STAFF_ROLES, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/**
 * PEI and PDP: restricted documents of one student, in versions. Every access, reads included,
 * goes through `SchoolActions.write`, so it leaves a row in `audit_log` (never the content).
 */
@Injectable()
export class StudentPlansService {
  constructor(private readonly actions: SchoolActions) {}

  templates(ctx: SchoolContext): PlanTemplates {
    requireAnyRole(ctx, [...STAFF_ROLES, 'guardian']);
    return { pei: [...PLAN_SECTIONS.pei], pdp: [...PLAN_SECTIONS.pdp] };
  }

  list(ctx: SchoolContext, studentId: string): Promise<StudentPlanVersion[]> {
    return this.actions.write(ctx, async (tx) => {
      await this.access(tx, ctx, studentId);
      const rows = await this.versions(tx, studentId);
      return {
        result: rows,
        record: {
          action: 'student_plan.list',
          targetId: studentId,
          details: { count: rows.length },
        },
      };
    });
  }

  read(ctx: SchoolContext, planId: string): Promise<StudentPlan> {
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select({ plan: studentPlans, authorName: users.displayName })
        .from(studentPlans)
        .innerJoin(users, eq(users.id, studentPlans.authorId))
        .where(eq(studentPlans.id, planId));
      if (!row) throw notFound('student_plan_not_found', 'Documento inesistente.');
      const access = await this.access(tx, ctx, row.plan.studentId);
      return {
        result: {
          ...toVersion(row.plan, row.authorName),
          sections: row.plan.sections as StudentPlan['sections'],
          measures: row.plan.measures as PlanMeasure[],
          access,
        },
        record: {
          action: 'student_plan.read',
          targetId: planId,
          details: {
            studentId: row.plan.studentId,
            kind: row.plan.kind,
            version: row.plan.version,
          },
        },
      };
    });
  }

  /** A new version: the next number for this student, year and kind; earlier ones stay. */
  createVersion(
    ctx: SchoolContext,
    studentId: string,
    input: CreateStudentPlan,
  ): Promise<CreatedResponse> {
    const id = newId('studentPlan');
    return this.actions.write(ctx, async (tx) => {
      if ((await this.access(tx, ctx, studentId)) !== 'write')
        throw forbidden('plan_read_only', 'Puoi leggere il documento, non modificarlo.');
      const check = checkPlanSections(input.kind, input.sections);
      if (!check.ok)
        throw badRequest('unknown_section', `Sezione non prevista dal modello: ${check.key}.`);
      const measuresCheck = checkPlanMeasures(input.measures);
      if (!measuresCheck.ok)
        throw badRequest(
          measuresCheck.reason,
          'Misure: al massimo 60, non vuote, senza ripetizioni.',
        );
      const subjectIds = [
        ...new Set(input.measures.flatMap((m) => (m.subjectId ? [m.subjectId] : []))),
      ];
      if (subjectIds.length > 0) {
        const known = await tx
          .select({ id: subjects.id })
          .from(subjects)
          .where(inArray(subjects.id, subjectIds));
        if (known.length !== subjectIds.length)
          throw badRequest('unknown_subject', 'Una misura indica una materia inesistente.');
      }
      const [year] = await tx
        .select({ id: schoolYears.id })
        .from(schoolYears)
        .where(eq(schoolYears.id, input.schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const existing = await tx
        .select({ version: studentPlans.version })
        .from(studentPlans)
        .where(
          and(
            eq(studentPlans.studentId, studentId),
            eq(studentPlans.schoolYearId, input.schoolYearId),
            eq(studentPlans.kind, input.kind),
          ),
        );
      // Two authors at once: the unique key refuses the second (409), nothing is overwritten.
      const version = nextPlanVersion(existing.map((e) => e.version));
      await tx.insert(studentPlans).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        schoolYearId: input.schoolYearId,
        kind: input.kind,
        version,
        sections: input.sections,
        measures: input.measures,
        authorId: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'student_plan.version',
          targetId: id,
          details: { studentId, kind: input.kind, version, measures: input.measures.length },
        },
      };
    });
  }

  /**
   * The compensatory and dispensatory measures in force (latest version of each plan), for the
   * administration and the student's class teachers, e.g. during an assessment. Audited.
   */
  measures(ctx: SchoolContext, studentId: string, subjectId?: string): Promise<PlanMeasures> {
    return this.actions.write(ctx, async (tx) => {
      const relation = await relationToStudent(tx, ctx, studentId, todayInItaly());
      if (relation !== 'admin' && relation !== 'teacher')
        throw forbidden('plan_access_denied', 'Le misure le vedono i docenti della classe.');
      const rows = await tx
        .select({ plan: studentPlans, yearStartsOn: schoolYears.startsOn })
        .from(studentPlans)
        .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
        .where(eq(studentPlans.studentId, studentId));
      const inForce = measuresInForce(
        rows.map((r) => ({
          id: r.plan.id,
          kind: r.plan.kind,
          version: r.plan.version,
          yearStartsOn: r.yearStartsOn,
          measures: r.plan.measures as PlanMeasure[],
        })),
        subjectId,
      );
      const yearOf = new Map(rows.map((r) => [r.plan.id, r.plan.schoolYearId]));
      return {
        result: {
          studentId,
          plans: inForce.plans.map((p) => ({
            id: p.id,
            kind: p.kind,
            version: p.version,
            schoolYearId: yearOf.get(p.id) ?? '',
          })),
          measures: inForce.measures,
        },
        record: {
          action: 'student_plan.measures_read',
          targetId: studentId,
          details: { plans: inForce.plans.map((p) => p.id), subjectId: subjectId ?? null },
        },
      };
    });
  }

  /** Administration and class council write, guardians read, nobody else (the student neither). */
  private async access(
    tx: TenantTransaction,
    ctx: SchoolContext,
    studentId: string,
  ): Promise<Exclude<PlanAccess, 'none'>> {
    const access = planAccess(await relationToStudent(tx, ctx, studentId, todayInItaly()));
    if (access === 'none') throw forbidden('plan_access_denied', 'Questo documento è riservato.');
    return access;
  }

  private async versions(tx: TenantTransaction, studentId: string) {
    const rows = await tx
      .select({ plan: studentPlans, authorName: users.displayName })
      .from(studentPlans)
      .innerJoin(users, eq(users.id, studentPlans.authorId))
      .where(eq(studentPlans.studentId, studentId))
      .orderBy(asc(studentPlans.kind), asc(studentPlans.schoolYearId), asc(studentPlans.version));
    return rows.map((r) => toVersion(r.plan, r.authorName));
  }
}

function toVersion(row: typeof studentPlans.$inferSelect, authorName: string): StudentPlanVersion {
  return {
    id: row.id,
    studentId: row.studentId,
    schoolYearId: row.schoolYearId,
    kind: row.kind,
    version: row.version,
    authorId: row.authorId,
    authorName,
    createdAt: row.createdAt.toISOString(),
  };
}
