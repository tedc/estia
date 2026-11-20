import { Injectable } from '@nestjs/common';
import type {
  CommonPlanMeasure,
  CreatedResponse,
  CreateStudentPlan,
  PlanMeasures,
  PlanTemplates,
  StudentPlan,
  StudentPlanVersion,
} from '@registro/contracts';
import { schoolYears, studentPlans, subjects, type TenantTransaction } from '@registro/db';
import {
  COMMON_PLAN_MEASURES,
  checkPlanMeasures,
  checkPlanSections,
  measuresInForce,
  newId,
  nextPlanVersion,
  PLAN_SECTIONS,
  type PlanMeasure,
  planAccess,
  STUDENT_PLAN_KINDS,
  type StudentPlanKind,
} from '@registro/domain';
import { and, eq, inArray } from 'drizzle-orm';
import {
  requireAnyRole,
  STAFF_ROLES,
  type StudentRelation,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';
import { isStudentAthleteIn } from '../student-athletes/student-athletes.service';
import { approvalsOf, enrollmentInYear, planVersions, studentIsAdult } from './plan-queries';
import { planSignatureViews } from './plan-signatures';

/**
 * PEI, PDP and PFI: documents of one student, in versions. Every access, reads included, goes
 * through `SchoolActions.write`, so it leaves a row in `audit_log` (never the content).
 */
@Injectable()
export class StudentPlansService {
  constructor(private readonly actions: SchoolActions) {}

  templates(ctx: SchoolContext): PlanTemplates {
    requireAnyRole(ctx, [...STAFF_ROLES, 'guardian', 'student']);
    return {
      pei: [...PLAN_SECTIONS.pei],
      pdp: [...PLAN_SECTIONS.pdp],
      pfi: [...PLAN_SECTIONS.pfi],
      pfp: [...PLAN_SECTIONS.pfp],
    };
  }

  /** The common measures, for whoever writes a plan. */
  commonMeasures(ctx: SchoolContext): CommonPlanMeasure[] {
    requireAnyRole(ctx, STAFF_ROLES);
    return COMMON_PLAN_MEASURES.map((m) => ({ ...m }));
  }

  list(ctx: SchoolContext, studentId: string): Promise<StudentPlanVersion[]> {
    const refusal = {
      action: 'student_plan.list_refused',
      targetId: studentId,
      details: { studentId },
    };
    return this.actions.recordingRefusal(ctx, refusal, () => this.listPlans(ctx, studentId));
  }

  private listPlans(ctx: SchoolContext, studentId: string): Promise<StudentPlanVersion[]> {
    return this.actions.write(ctx, async (tx) => {
      const relation = await this.relation(tx, ctx, studentId);
      const adult = relation === 'self' && (await studentIsAdult(tx, studentId, todayInItaly()));
      const kinds = readableKinds(relation, adult);
      if (kinds.length === 0)
        throw forbidden('plan_access_denied', 'Questo documento è riservato.');
      const rows = (await planVersions(tx, studentId))
        .filter((v) => kinds.includes(v.kind))
        .map(({ row: _row, ...version }) => version);
      return {
        result: rows,
        record: {
          action: 'student_plan.list',
          targetId: studentId,
          details: { studentId, count: rows.length },
        },
      };
    });
  }

  read(ctx: SchoolContext, planId: string): Promise<StudentPlan> {
    const refusal = { action: 'student_plan.read_refused', targetId: planId };
    return this.actions.recordingRefusal(ctx, refusal, () => this.readPlan(ctx, planId));
  }

  private readPlan(ctx: SchoolContext, planId: string): Promise<StudentPlan> {
    return this.actions.write(ctx, async (tx) => {
      const [plan] = await tx.select().from(studentPlans).where(eq(studentPlans.id, planId));
      if (!plan) throw notFound('student_plan_not_found', 'Documento inesistente.');
      const relation = await this.relation(tx, ctx, plan.studentId);
      const adult =
        relation === 'self' && (await studentIsAdult(tx, plan.studentId, todayInItaly()));
      const access = planAccess(relation, plan.kind, adult);
      if (access === 'none') throw forbidden('plan_access_denied', 'Questo documento è riservato.');
      const [found] = await planVersions(tx, plan.studentId, { planId });
      if (!found) throw notFound('student_plan_not_found', 'Documento inesistente.');
      const { row, ...version } = found;
      return {
        result: {
          ...version,
          sections: row.sections as StudentPlan['sections'],
          measures: row.measures as PlanMeasure[],
          access,
        },
        record: {
          action: 'student_plan.read',
          targetId: planId,
          details: { studentId: plan.studentId, kind: plan.kind, version: plan.version },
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
      const access = planAccess(await this.relation(tx, ctx, studentId), input.kind);
      if (access === 'none') throw forbidden('plan_access_denied', 'Questo documento è riservato.');
      if (access !== 'write')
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
      if (input.kind === 'pfi' && !(await enrollmentInYear(tx, studentId, year.id))?.vocational)
        throw unprocessable(
          'pfi_not_vocational',
          'Il PFI è degli studenti di un indirizzo professionale in quell’anno.',
        );
      if (input.kind === 'pfp' && !(await isStudentAthleteIn(tx, studentId, year.id)))
        throw unprocessable(
          'pfp_not_athlete',
          'Il PFP è degli studenti-atleti riconosciuti dalla scuola per quell’anno.',
        );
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
    // A refusal is traced too, like every special-category read (SEC-10).
    const refusal = {
      action: 'student_plan.measures_read_refused',
      targetId: studentId,
      details: { studentId },
    };
    return this.actions.recordedRead(ctx, refusal, async (tx) => {
      const relation = await specialRelation(tx, ctx, studentId, todayInItaly());
      if (relation !== 'admin' && relation !== 'teacher')
        throw forbidden('plan_access_denied', 'Le misure le vedono i docenti della classe.');
      const rows = await tx
        .select({ plan: studentPlans, yearStartsOn: schoolYears.startsOn })
        .from(studentPlans)
        .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
        .where(eq(studentPlans.studentId, studentId));
      const approvals = await approvalsOf(
        tx,
        rows.map((r) => r.plan.id),
      );
      const inForce = measuresInForce(
        rows.map((r) => ({
          id: r.plan.id,
          kind: r.plan.kind,
          version: r.plan.version,
          yearStartsOn: r.yearStartsOn,
          measures: r.plan.measures as PlanMeasure[],
          approved: approvals.has(r.plan.id),
        })),
        subjectId,
      );
      const yearOf = new Map(rows.map((r) => [r.plan.id, r.plan.schoolYearId]));
      // Whether each plan in force counts as signed by the family (HYB-6).
      const views = await planSignatureViews(
        tx,
        studentId,
        inForce.plans.map((p) => ({ id: p.id, kind: p.kind, approved: p.approved })),
      );
      return {
        result: {
          studentId,
          plans: inForce.plans.map((p) => ({
            id: p.id,
            kind: p.kind,
            version: p.version,
            schoolYearId: yearOf.get(p.id) ?? '',
            approved: p.approved,
            signed: views.get(p.id)?.signatureStatus?.signed ?? null,
          })),
          measures: inForce.measures,
        },
        record: {
          action: 'student_plan.measures_read',
          targetId: studentId,
          details: {
            studentId,
            plans: inForce.plans.map((p) => p.id),
            subjectId: subjectId ?? null,
          },
        },
      };
    });
  }

  private relation(
    tx: TenantTransaction,
    ctx: SchoolContext,
    studentId: string,
  ): Promise<StudentRelation> {
    return specialRelation(tx, ctx, studentId, todayInItaly());
  }
}

/** The kinds of plan this person may read for the student (the student: PFI and PFP, all once of age). */
function readableKinds(relation: StudentRelation, studentIsAdult: boolean): StudentPlanKind[] {
  return STUDENT_PLAN_KINDS.filter((kind) => planAccess(relation, kind, studentIsAdult) !== 'none');
}
