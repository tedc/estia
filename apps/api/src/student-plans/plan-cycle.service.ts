import { Injectable } from '@nestjs/common';
import type {
  AppointPfiTutor,
  ApproveStudentPlan,
  CancelRequest,
  CreatedResponse,
  PfiTutee,
  PfiTutor,
  PlanDeadlineRow,
  PlanDeadlines,
  PlanDeadlinesSettings,
  PlanNeed,
  RecordPlanNeed,
  SignStudentPlan,
} from '@registro/contracts';
import {
  classGroups,
  collegialBodies,
  courses,
  enrollments,
  guardianships,
  pfiTutors,
  schools,
  schoolYears,
  studentPlanApprovals,
  studentPlanNeeds,
  studentPlanSignatures,
  studentPlans,
  students,
  type TenantTransaction,
  teachings,
  users,
} from '@registro/db';
import {
  type PlanDeadlines as DomainPlanDeadlines,
  milestoneStatus,
  newId,
  PLAN_APPROVING_BODY,
  planDeadlines,
  planMilestones,
  planSignerRole,
  planSignNotified,
  type StudentPlanKind,
} from '@registro/domain';
import { and, asc, desc, eq, inArray, isNull, lte } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { meetingOf, requireBodyRole } from '../bodies/bodies.service';
import {
  hasCapability,
  PRESIDENZA_ROLES,
  relationToStudent,
  requireAnyRole,
  requireCouncilChair,
  requireSpecialData,
  STAFF_ROLES,
  specialRelation,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { badRequest, forbidden, notFound, unprocessable } from '../common/api-errors';
import { guardianMayAct } from '../common/guardians';
import { notify } from '../common/notify';
import { cancellationBy, cancellationOf } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { planSignaturePolicyOf, planSignNoticeOf } from '../school-settings/criteria';
import { enrollmentInYear, studentIsAdult } from './plan-queries';

const DEADLINE_COLUMNS = {
  peiInitial: 'peiInitialDueOn',
  peiInterim: 'peiInterimDueOn',
  peiFinal: 'peiFinalDueOn',
  pdpInitial: 'pdpInitialDueOn',
  pfiInitial: 'pfiInitialDueOn',
  pfiFinal: 'pfiFinalDueOn',
} as const satisfies Record<keyof DomainPlanDeadlines, keyof typeof schools.$inferSelect>;

/**
 * The cycle of a plan around its versions: approval (GLO for the PEI, class council for the PDP
 * and the PFI), the family's acknowledgement or signature, the PFI tutor, the legal deadlines.
 * Every act and every read of who has a plan is audited; the content stays in the versions.
 */
@Injectable()
export class PlanCycleService {
  constructor(private readonly actions: SchoolActions) {}

  /** Approves the latest version of its year and kind, once. */
  approve(ctx: SchoolContext, planId: string, input: ApproveStudentPlan): Promise<CreatedResponse> {
    const id = newId('planApproval');
    return this.actions.write(ctx, async (tx) => {
      const plan = await planOf(tx, planId);
      if (input.decidedOn > todayInItaly())
        throw badRequest('decided_in_future', 'La data della delibera non può essere futura.');
      await this.requireApprover(tx, ctx, plan, input.meetingId);
      const [latest] = await tx
        .select({ id: studentPlans.id })
        .from(studentPlans)
        .where(
          and(
            eq(studentPlans.studentId, plan.studentId),
            eq(studentPlans.schoolYearId, plan.schoolYearId),
            eq(studentPlans.kind, plan.kind),
          ),
        )
        .orderBy(desc(studentPlans.version))
        .limit(1);
      if (latest?.id !== plan.id)
        throw unprocessable('plan_not_latest', 'Si approva l’ultima versione del documento.');
      const [standing] = await tx
        .select({ id: studentPlanApprovals.id })
        .from(studentPlanApprovals)
        .where(
          and(eq(studentPlanApprovals.planId, planId), isNull(studentPlanApprovals.cancelledAt)),
        );
      if (standing) throw unprocessable('plan_already_approved', 'La versione è già approvata.');
      await tx.insert(studentPlanApprovals).values({
        id,
        schoolId: ctx.schoolId,
        planId,
        stage: input.stage,
        decidedOn: input.decidedOn,
        meetingId: input.meetingId ?? null,
        approvedBy: ctx.userId,
      });
      // Who signs hears of it (PLAN-4), as the school chose: the plan's id only, never its kind.
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'plan_to_sign',
        targetId: planId,
        studentId: plan.studentId,
        userIds: await signersToTell(tx, plan.studentId, plan.kind),
      });
      return {
        result: { id },
        record: {
          action: 'student_plan.approve',
          targetId: planId,
          details: {
            studentId: plan.studentId,
            kind: plan.kind,
            version: plan.version,
            stage: input.stage,
            decidedOn: input.decidedOn,
            meetingId: input.meetingId ?? null,
          },
        },
      };
    });
  }

  /** A mistaken approval is annulled with a reason (the administration); never deleted. */
  cancelApproval(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(studentPlanApprovals)
        .where(eq(studentPlanApprovals.id, id));
      if (!row) throw notFound('plan_approval_not_found', 'Approvazione inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Già annullata.');
      await tx
        .update(studentPlanApprovals)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentPlanApprovals.id, id));
      return {
        result: { id },
        record: {
          action: 'student_plan.approval_cancel',
          targetId: id,
          details: { planId: row.planId, reason: input.reason },
        },
      };
    });
  }

  /**
   * A guardian takes an approved version (acknowledges or signs it), once; the student does it for
   * their own PFI and, once of age, for every plan of theirs (`role: 'self'`); the guardians of a
   * student of age too if the school says so (`planSignerRole`). Who, on whose behalf and when are
   * kept.
   */
  sign(ctx: SchoolContext, planId: string, input: SignStudentPlan): Promise<CreatedResponse> {
    const id = newId('planSignature');
    return this.actions.write(ctx, async (tx) => {
      const plan = await planOf(tx, planId);
      const today = todayInItaly();
      const relation = await relationToStudent(tx, ctx, plan.studentId, today);
      const adult = await studentIsAdult(tx, plan.studentId, today);
      const role = planSignerRole(relation, plan.kind, adult, await planSignaturePolicyOf(tx));
      if (!role)
        throw forbidden(
          'plan_signature_denied',
          adult
            ? 'Firma lo studente maggiorenne (la famiglia, se la scuola lo prevede).'
            : 'Firma la famiglia (lo studente per il suo PFI).',
        );
      const [approval] = await tx
        .select({ id: studentPlanApprovals.id })
        .from(studentPlanApprovals)
        .where(
          and(eq(studentPlanApprovals.planId, planId), isNull(studentPlanApprovals.cancelledAt)),
        );
      if (!approval) throw unprocessable('plan_not_approved', 'Si firma una versione approvata.');
      const [signed] = await tx
        .select({ id: studentPlanSignatures.id })
        .from(studentPlanSignatures)
        .where(
          and(
            eq(studentPlanSignatures.planId, planId),
            eq(studentPlanSignatures.userId, ctx.userId),
          ),
        );
      if (signed) throw unprocessable('plan_already_signed', 'Hai già firmato questa versione.');
      await tx.insert(studentPlanSignatures).values({
        id,
        schoolId: ctx.schoolId,
        planId,
        userId: ctx.userId,
        kind: input.kind,
        role,
      });
      return {
        result: { id },
        record: {
          action: 'student_plan.sign',
          targetId: planId,
          details: { studentId: plan.studentId, kind: plan.kind, signature: input.kind, role },
        },
      };
    });
  }

  /** The presidenza appoints the PFI tutor among the teachers of the student's class. */
  appointTutor(
    ctx: SchoolContext,
    studentId: string,
    input: AppointPfiTutor,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    const id = newId('pfiTutor');
    return this.actions.write(ctx, async (tx) => {
      const enrollment = await enrollmentInYear(tx, studentId, input.schoolYearId);
      if (!enrollment?.vocational)
        throw unprocessable(
          'pfi_not_vocational',
          'Il tutor del PFI è per gli studenti di un indirizzo professionale in quell’anno.',
        );
      const [post] = await tx
        .select({ id: teachings.id })
        .from(teachings)
        .where(
          and(
            eq(teachings.teacherId, input.teacherId),
            eq(teachings.classGroupId, enrollment.classGroupId),
          ),
        )
        .limit(1);
      if (!post) throw badRequest('tutor_not_class_teacher', 'Il tutor è un docente della classe.');
      const [current] = await tx
        .select({ id: pfiTutors.id })
        .from(pfiTutors)
        .where(
          and(
            eq(pfiTutors.studentId, studentId),
            eq(pfiTutors.schoolYearId, input.schoolYearId),
            isNull(pfiTutors.cancelledAt),
          ),
        );
      if (current)
        throw unprocessable(
          'tutor_exists',
          'Lo studente ha già un tutor: annulla la nomina prima.',
        );
      await tx.insert(pfiTutors).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        schoolYearId: input.schoolYearId,
        teacherId: input.teacherId,
        appointedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'pfi_tutor.appoint',
          targetId: id,
          details: { studentId, schoolYearId: input.schoolYearId, teacherId: input.teacherId },
        },
      };
    });
  }

  cancelTutor(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(pfiTutors).where(eq(pfiTutors.id, id));
      if (!row) throw notFound('pfi_tutor_not_found', 'Nomina inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Già annullata.');
      await tx.update(pfiTutors).set(cancellationBy(ctx, input.reason)).where(eq(pfiTutors.id, id));
      return {
        result: { id },
        record: { action: 'pfi_tutor.cancel', targetId: id, details: { reason: input.reason } },
      };
    });
  }

  /** The tutors of a student, annulled ones included: whoever may see the student. */
  tutors(ctx: SchoolContext, studentId: string): Promise<PfiTutor[]> {
    return this.actions.read(ctx, async (tx) => {
      await specialRelation(tx, ctx, studentId, todayInItaly());
      const teacher = alias(users, 'teacher');
      const rows = await tx
        .select({ t: pfiTutors, teacherName: teacher.displayName })
        .from(pfiTutors)
        .innerJoin(teacher, eq(teacher.id, pfiTutors.teacherId))
        .where(eq(pfiTutors.studentId, studentId))
        .orderBy(asc(pfiTutors.createdAt));
      return rows.map(({ t, teacherName }) => ({
        id: t.id,
        studentId: t.studentId,
        schoolYearId: t.schoolYearId,
        teacherId: t.teacherId,
        teacherName,
        appointedBy: t.appointedBy,
        appointedAt: t.createdAt.toISOString(),
        cancellation: cancellationOf(t),
      }));
    });
  }

  /**
   * The appointments standing for a school year, with the student's class that year: a
   * teacher's own (`mine`), or every one for who keeps special-category data (`all`).
   */
  tutees(ctx: SchoolContext, schoolYearId: string, scope: 'mine' | 'all'): Promise<PfiTutee[]> {
    if (scope === 'all') requireSpecialData(ctx);
    else requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, async (tx) => {
      const teacher = alias(users, 'teacher');
      const rows = await tx
        .select({
          tutorId: pfiTutors.id,
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          teacherId: pfiTutors.teacherId,
          teacherName: teacher.displayName,
        })
        .from(pfiTutors)
        .innerJoin(students, eq(students.id, pfiTutors.studentId))
        .innerJoin(teacher, eq(teacher.id, pfiTutors.teacherId))
        .where(
          and(
            eq(pfiTutors.schoolYearId, schoolYearId),
            isNull(pfiTutors.cancelledAt),
            scope === 'mine' ? eq(pfiTutors.teacherId, ctx.userId) : undefined,
          ),
        )
        .orderBy(asc(students.familyName), asc(students.givenName));
      const out: PfiTutee[] = [];
      for (const row of rows) {
        const enrollment = await enrollmentInYear(tx, row.studentId, schoolYearId);
        out.push({
          ...row,
          classGroupId: enrollment?.classGroupId ?? null,
          className: enrollment ? `${enrollment.level}ª ${enrollment.section}` : null,
        });
      }
      return out;
    });
  }

  /** The deadlines in use: the school's own, the defaults of the domain elsewhere. */
  /**
   * Records that a student needs a PEI or a PDP (certification, diagnosis): from then on the
   * deadlines count them, even before a first version. Who keeps special-category data.
   */
  recordNeed(
    ctx: SchoolContext,
    studentId: string,
    input: RecordPlanNeed,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    const id = newId('planNeed');
    return this.actions.write(ctx, async (tx) => {
      await tx.insert(studentPlanNeeds).values({
        id,
        schoolId: ctx.schoolId,
        studentId,
        kind: input.kind,
        basis: input.basis,
        recordedOn: input.recordedOn,
        recordedBy: ctx.userId,
      });
      // The basis stays out of the audit row: it is health data.
      return {
        result: { id },
        record: {
          action: 'plan_need.record',
          targetId: id,
          details: { studentId, kind: input.kind },
        },
      };
    });
  }

  needs(ctx: SchoolContext, studentId: string): Promise<PlanNeed[]> {
    return this.actions.read(ctx, async (tx) => {
      const relation = await specialRelation(tx, ctx, studentId, todayInItaly());
      if (relation !== 'admin' && relation !== 'teacher')
        throw forbidden('plan_access_denied', 'Questo dato è riservato.');
      const rows = await tx
        .select()
        .from(studentPlanNeeds)
        .where(eq(studentPlanNeeds.studentId, studentId))
        .orderBy(asc(studentPlanNeeds.recordedOn));
      return rows.map((r) => ({
        id: r.id,
        studentId: r.studentId,
        kind: r.kind as 'pei' | 'pdp',
        basis: r.basis as RecordPlanNeed['basis'],
        recordedOn: r.recordedOn,
        cancellation: cancellationOf(r),
      }));
    });
  }

  cancelNeed(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx.select().from(studentPlanNeeds).where(eq(studentPlanNeeds.id, id));
      if (!row) throw notFound('plan_need_not_found', 'Bisogno inesistente.');
      await tx
        .update(studentPlanNeeds)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentPlanNeeds.id, id));
      return {
        result: { id },
        record: { action: 'plan_need.cancel', targetId: id, details: input },
      };
    });
  }

  deadlines(ctx: SchoolContext): Promise<PlanDeadlines> {
    if (!hasCapability(ctx, 'plans.deadlines')) requireAnyRole(ctx, STAFF_ROLES);
    return this.actions.read(ctx, (tx) => schoolDeadlines(tx));
  }

  updateDeadlines(ctx: SchoolContext, input: PlanDeadlinesSettings): Promise<CreatedResponse> {
    requireAnyRole(ctx, PRESIDENZA_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const values = Object.fromEntries(
        Object.entries(DEADLINE_COLUMNS).map(([key, column]) => [
          column,
          input[key as keyof PlanDeadlinesSettings],
        ]),
      );
      await tx.update(schools).set(values).where(eq(schools.id, ctx.schoolId));
      return {
        result: { id: ctx.schoolId },
        record: { action: 'school.plan_deadlines', targetId: ctx.schoolId, details: input },
      };
    });
  }

  /**
   * The deadlines of a school year, met or not, for the presidenza (every plan) and the inclusion
   * referent (PEI and PDP): who has a plan and where it stands, never what it says. Audited.
   */
  deadlineStatus(ctx: SchoolContext, schoolYearId: string): Promise<PlanDeadlineRow[]> {
    if (!hasCapability(ctx, 'plans.deadlines'))
      throw forbidden(
        'role_required',
        'Le scadenze le vedono la presidenza e il referente per l’inclusione.',
      );
    const kinds: StudentPlanKind[] = hasCapability(ctx, 'presidenza')
      ? ['pei', 'pdp', 'pfi']
      : ['pei', 'pdp'];
    return this.actions.write(ctx, async (tx) => {
      const [year] = await tx.select().from(schoolYears).where(eq(schoolYears.id, schoolYearId));
      if (!year) throw notFound('school_year_not_found', 'Anno scolastico inesistente.');
      const deadlines = await schoolDeadlines(tx);
      const today = todayInItaly();
      // The latest enrollment of each student in the year, still in the school.
      const enrolled = await tx
        .select({
          studentId: students.id,
          givenName: students.givenName,
          familyName: students.familyName,
          classGroupId: classGroups.id,
          level: classGroups.level,
          section: classGroups.section,
          vocational: courses.vocational,
          endReason: enrollments.endReason,
        })
        .from(enrollments)
        .innerJoin(classGroups, eq(classGroups.id, enrollments.classGroupId))
        .innerJoin(students, eq(students.id, enrollments.studentId))
        .leftJoin(courses, eq(courses.id, classGroups.courseId))
        .where(eq(classGroups.schoolYearId, schoolYearId))
        .orderBy(asc(enrollments.startsOn));
      const byStudent = new Map(enrolled.map((e) => [e.studentId, e]));
      for (const [studentId, e] of byStudent)
        if (e.endReason === 'transferred' || e.endReason === 'withdrawn')
          byStudent.delete(studentId);
      const studentIds = [...byStudent.keys()];
      if (studentIds.length === 0)
        return { result: [], record: auditRecord(schoolYearId, kinds, 0) };
      // A PEI or PDP is owed by who has one (this year or before) or, for the PEI, a GLO.
      const versions = await tx
        .select({ studentId: studentPlans.studentId, kind: studentPlans.kind })
        .from(studentPlans)
        .innerJoin(schoolYears, eq(schoolYears.id, studentPlans.schoolYearId))
        .where(
          and(
            inArray(studentPlans.studentId, studentIds),
            lte(schoolYears.startsOn, year.startsOn),
          ),
        );
      const glos = await tx
        .select({ studentId: collegialBodies.studentId })
        .from(collegialBodies)
        .where(
          and(
            eq(collegialBodies.schoolYearId, schoolYearId),
            inArray(collegialBodies.studentId, studentIds),
            isNull(collegialBodies.cancelledAt),
          ),
        );
      // A student owes a plan from a version, a GLO, or the need the office recorded (PLAN-3).
      const needs = await tx
        .select({ studentId: studentPlanNeeds.studentId, kind: studentPlanNeeds.kind })
        .from(studentPlanNeeds)
        .where(isNull(studentPlanNeeds.cancelledAt));
      const has = (studentId: string, kind: StudentPlanKind) =>
        versions.some((v) => v.studentId === studentId && v.kind === kind) ||
        needs.some((n) => n.studentId === studentId && n.kind === kind);
      const approvals = await tx
        .select({
          studentId: studentPlans.studentId,
          kind: studentPlans.kind,
          stage: studentPlanApprovals.stage,
          decidedOn: studentPlanApprovals.decidedOn,
        })
        .from(studentPlanApprovals)
        .innerJoin(studentPlans, eq(studentPlans.id, studentPlanApprovals.planId))
        .where(
          and(
            eq(studentPlans.schoolYearId, schoolYearId),
            isNull(studentPlanApprovals.cancelledAt),
          ),
        );
      const rows: PlanDeadlineRow[] = [];
      for (const e of byStudent.values()) {
        const milestones = planMilestones({
          yearStartsOn: year.startsOn,
          deadlines,
          pei: has(e.studentId, 'pei') || glos.some((g) => g.studentId === e.studentId),
          pdp: has(e.studentId, 'pdp'),
          vocationalLevel: e.vocational ? e.level : null,
        });
        for (const m of milestones) {
          if (!kinds.includes(m.kind)) continue;
          const doneOn =
            approvals
              .filter(
                (a) => a.studentId === e.studentId && a.kind === m.kind && a.stage === m.stage,
              )
              .map((a) => a.decidedOn)
              .sort()[0] ?? null;
          rows.push({
            studentId: e.studentId,
            studentName: `${e.familyName} ${e.givenName}`,
            classGroupId: e.classGroupId,
            className: `${e.level}ª ${e.section}`,
            kind: m.kind,
            stage: m.stage,
            dueOn: m.dueOn,
            status: milestoneStatus(m.dueOn, doneOn, today),
            doneOn,
          });
        }
      }
      rows.sort(
        (a, b) =>
          a.dueOn.localeCompare(b.dueOn) ||
          a.className.localeCompare(b.className) ||
          a.studentName.localeCompare(b.studentName),
      );
      return { result: rows, record: auditRecord(schoolYearId, kinds, rows.length) };
    });
  }

  /**
   * Who records an approval: the chair of the meeting that decided it (the GLO for a PEI, the
   * class council for a PDP or PFI); without a meeting, the chair of the student's GLO or the
   * administration for a PEI, the council chair (coordinator or presidenza) otherwise.
   */
  private async requireApprover(
    tx: TenantTransaction,
    ctx: SchoolContext,
    plan: typeof studentPlans.$inferSelect,
    meetingId: string | undefined,
  ) {
    const expected = PLAN_APPROVING_BODY[plan.kind];
    const enrollment = await enrollmentInYear(tx, plan.studentId, plan.schoolYearId);
    if (meetingId) {
      const { body, meeting } = await meetingOf(tx, meetingId);
      const ofStudent =
        body.kind === expected &&
        (expected === 'glo'
          ? body.studentId === plan.studentId
          : body.classGroupId !== null && body.classGroupId === enrollment?.classGroupId);
      if (!ofStudent)
        throw badRequest(
          'wrong_body',
          expected === 'glo'
            ? 'Il PEI lo approva il GLO dello studente.'
            : 'Lo approva il consiglio della classe dello studente.',
        );
      if (meeting.cancelledAt) throw unprocessable('meeting_cancelled', 'La riunione è annullata.');
      return requireBodyRole(tx, ctx, body, 'convene');
    }
    if (expected === 'glo') {
      const [glo] = await tx
        .select()
        .from(collegialBodies)
        .where(
          and(
            eq(collegialBodies.studentId, plan.studentId),
            eq(collegialBodies.schoolYearId, plan.schoolYearId),
            isNull(collegialBodies.cancelledAt),
          ),
        );
      if (glo) return requireBodyRole(tx, ctx, glo, 'convene');
      return requireSpecialData(ctx);
    }
    if (!enrollment)
      throw unprocessable('not_enrolled', 'Lo studente non ha una classe nell’anno.');
    return requireCouncilChair(tx, ctx, enrollment.classGroupId);
  }
}

/**
 * Who is told of an approved version to sign (PLAN-4): the guardians who may act on the record
 * (never one excluded by a court, those of a student of age as the school decided), and the
 * student for their own PFI or, of age, for every plan (PLAN-5); nobody for a kind the school
 * left out.
 */
async function signersToTell(
  tx: TenantTransaction,
  studentId: string,
  kind: StudentPlanKind,
): Promise<string[]> {
  if (planSignNotified(kind, await planSignNoticeOf(tx)).length === 0) return [];
  const today = todayInItaly();
  // Who is told is who may sign (`planSignerRole`, PLAN-5): a student of age signs every plan
  // of theirs, their guardians only if the school keeps them among the signers.
  const adult = await studentIsAdult(tx, studentId, today);
  const policy = await planSignaturePolicyOf(tx);
  const result: string[] = [];
  if (planSignerRole('guardian', kind, adult, policy)) {
    const links = await tx
      .select({ userId: guardianships.userId })
      .from(guardianships)
      .where(eq(guardianships.studentId, studentId));
    for (const { userId } of links)
      if (await guardianMayAct(tx, userId, studentId, 'record', today)) result.push(userId);
  }
  if (planSignerRole('self', kind, adult, policy)) {
    const [student] = await tx
      .select({ userId: students.userId })
      .from(students)
      .where(eq(students.id, studentId));
    if (student?.userId) result.push(student.userId);
  }
  return result;
}

async function planOf(tx: TenantTransaction, planId: string) {
  const [plan] = await tx.select().from(studentPlans).where(eq(studentPlans.id, planId));
  if (!plan) throw notFound('student_plan_not_found', 'Documento inesistente.');
  return plan;
}

async function schoolDeadlines(tx: TenantTransaction): Promise<DomainPlanDeadlines> {
  const [school] = await tx.select().from(schools);
  return planDeadlines(
    Object.fromEntries(
      Object.entries(DEADLINE_COLUMNS).map(([key, column]) => [key, school?.[column] ?? null]),
    ),
  );
}

function auditRecord(schoolYearId: string, kinds: StudentPlanKind[], rows: number) {
  return {
    action: 'student_plan.deadlines',
    targetId: schoolYearId,
    details: { kinds, rows },
  };
}
