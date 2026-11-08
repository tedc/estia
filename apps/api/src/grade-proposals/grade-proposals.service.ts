import { Injectable } from '@nestjs/common';
import type {
  CancelRequest,
  ConfirmedProposals,
  ConfirmGradeProposal,
  ConfirmGradeProposals,
  CreatedResponse,
  GradeProposal,
} from '@registro/contracts';
import {
  apiClients,
  assessments,
  auditLog,
  clientGrants,
  gradeProposals,
  grades,
  students,
  type TenantTransaction,
} from '@registro/db';
import { newId, proposalState } from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { hasAnyRole, PRESIDENZA_ROLES } from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancellationBy } from '../register/cancellation';
import { recordGrade } from '../register/register.service';
import type { SchoolContext } from '../school-context/school-context';

type Proposal = typeof gradeProposals.$inferSelect;
type Assessment = typeof assessments.$inferSelect;

/**
 * The proposals an external tool sent (PRV-2), in the register: the teacher of the assessment
 * confirms them one by one or all together, and only then they are grades (acts like the others:
 * cancelled, never deleted); or discards them. The presidenza reads them. The points are read
 * only here: students and families have no route to proposals, and the grade has no points.
 */
@Injectable()
export class GradeProposalsService {
  constructor(private readonly actions: SchoolActions) {}

  list(ctx: SchoolContext, assessmentId: string): Promise<GradeProposal[]> {
    return this.actions.read(ctx, async (tx) => {
      await readableAssessment(tx, ctx, assessmentId);
      const rows = await tx
        .select({
          p: gradeProposals,
          clientName: apiClients.name,
          a: assessments,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(gradeProposals)
        .innerJoin(assessments, eq(assessments.id, gradeProposals.assessmentId))
        .innerJoin(clientGrants, eq(clientGrants.id, gradeProposals.grantId))
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .innerJoin(students, eq(students.id, gradeProposals.studentId))
        .where(eq(gradeProposals.assessmentId, assessmentId))
        .orderBy(asc(gradeProposals.createdAt));
      return rows.map(toProposal);
    });
  }

  /** Every proposal of the teacher still waiting, for the list of what to confirm. */
  pending(ctx: SchoolContext): Promise<GradeProposal[]> {
    return this.actions.read(ctx, async (tx) => {
      const rows = await tx
        .select({
          p: gradeProposals,
          clientName: apiClients.name,
          a: assessments,
          givenName: students.givenName,
          familyName: students.familyName,
        })
        .from(gradeProposals)
        .innerJoin(assessments, eq(assessments.id, gradeProposals.assessmentId))
        .innerJoin(clientGrants, eq(clientGrants.id, gradeProposals.grantId))
        .innerJoin(apiClients, eq(apiClients.id, clientGrants.clientId))
        .innerJoin(students, eq(students.id, gradeProposals.studentId))
        .where(
          and(
            eq(assessments.teacherId, ctx.userId),
            isNull(assessments.cancelledAt),
            isNull(gradeProposals.confirmedAt),
            isNull(gradeProposals.cancelledAt),
          ),
        )
        .orderBy(asc(assessments.date), asc(gradeProposals.createdAt));
      return rows.map(toProposal);
    });
  }

  confirmOne(
    ctx: SchoolContext,
    proposalId: string,
    input: ConfirmGradeProposal,
  ): Promise<ConfirmedProposals> {
    return this.actions.write(ctx, async (tx) => {
      const [proposal] = await tx
        .select()
        .from(gradeProposals)
        .where(eq(gradeProposals.id, proposalId));
      if (!proposal) throw notFound('grade_proposal_not_found', 'Proposta inesistente.');
      const assessment = await ownAssessment(tx, ctx, proposal.assessmentId);
      requireStanding(assessment);
      const gradeId = await confirm(tx, ctx, assessment, proposal, {
        comment: input.comment ?? proposal.comment,
        visibleToFamily: input.visibleToFamily,
        weight: input.weight,
      });
      return {
        result: { gradeIds: [gradeId] },
        record: {
          action: 'grade_proposal.confirm',
          targetId: proposalId,
          details: { gradeId, assessmentId: assessment.id },
        },
      };
    });
  }

  /** The chosen proposals of an assessment (every one waiting if none is chosen) become grades. */
  confirmMany(
    ctx: SchoolContext,
    assessmentId: string,
    input: ConfirmGradeProposals,
  ): Promise<ConfirmedProposals> {
    return this.actions.write(ctx, async (tx) => {
      const assessment = await ownAssessment(tx, ctx, assessmentId);
      requireStanding(assessment);
      const rows = await tx
        .select()
        .from(gradeProposals)
        .where(
          and(
            eq(gradeProposals.assessmentId, assessmentId),
            input.proposalIds ? inArray(gradeProposals.id, input.proposalIds) : undefined,
          ),
        )
        .orderBy(asc(gradeProposals.createdAt));
      if (input.proposalIds && rows.length !== input.proposalIds.length)
        throw notFound('grade_proposal_not_found', 'Una delle proposte non è di questa verifica.');
      const waiting = input.proposalIds ? rows : rows.filter((p) => proposalState(p) === 'pending');
      if (waiting.length === 0)
        throw unprocessable('no_pending_proposals', 'Nessuna proposta da confermare.');
      const gradeIds: string[] = [];
      for (const proposal of waiting)
        gradeIds.push(
          await confirm(tx, ctx, assessment, proposal, {
            comment: proposal.comment,
            visibleToFamily: input.visibleToFamily,
            weight: input.weight,
          }),
        );
      return {
        result: { gradeIds },
        record: {
          action: 'grade_proposal.confirm_many',
          targetId: assessmentId,
          details: { proposalIds: waiting.map((p) => p.id), gradeIds },
        },
      };
    });
  }

  /** Discarded with a reason, never deleted: the trace of what the tool proposed stays. */
  discard(ctx: SchoolContext, proposalId: string, input: CancelRequest): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const [proposal] = await tx
        .select()
        .from(gradeProposals)
        .where(eq(gradeProposals.id, proposalId));
      if (!proposal) throw notFound('grade_proposal_not_found', 'Proposta inesistente.');
      await ownAssessment(tx, ctx, proposal.assessmentId);
      requirePending(proposal);
      await tx
        .update(gradeProposals)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(gradeProposals.id, proposalId));
      return {
        result: { id: proposalId },
        record: { action: 'grade_proposal.discard', targetId: proposalId, details: input },
      };
    });
  }
}

/** The grade the teacher gives: the proposal's written grade and comment, never its points. */
async function confirm(
  tx: TenantTransaction,
  ctx: SchoolContext,
  assessment: Assessment,
  proposal: Proposal,
  input: { comment: string | null; visibleToFamily: boolean; weight: number },
): Promise<string> {
  requirePending(proposal);
  await requireNotGraded(tx, proposal);
  const gradeId = await recordGrade(tx, ctx, {
    studentId: proposal.studentId,
    subjectId: assessment.subjectId,
    date: assessment.date,
    kind: assessment.kind,
    written: proposal.written,
    weight: input.weight,
    comment: input.comment ?? undefined,
    visibleToFamily: input.visibleToFamily,
  });
  await tx
    .update(gradeProposals)
    .set({ gradeId, confirmedAt: new Date(), confirmedBy: ctx.userId })
    .where(and(eq(gradeProposals.id, proposal.id), isNull(gradeProposals.confirmedAt)));
  // The grade is an act of its own in the trace, as when it is written by hand.
  await tx.insert(auditLog).values({
    id: newId('audit'),
    schoolId: ctx.schoolId,
    actorId: ctx.userId,
    actorKind: 'human',
    action: 'grade.create',
    targetId: gradeId,
    details: {
      studentId: proposal.studentId,
      proposalId: proposal.id,
      signInMethod: ctx.signInMethod,
    },
  });
  return gradeId;
}

function requirePending(proposal: Proposal): void {
  const state = proposalState(proposal);
  if (state !== 'pending')
    throw unprocessable(
      `proposal_${state}`,
      state === 'confirmed' ? 'La proposta è già un voto.' : 'La proposta è stata scartata.',
    );
}

/** A cancelled assessment gives no grades: its proposals can only be discarded. */
function requireStanding(assessment: Assessment): void {
  if (assessment.cancelledAt)
    throw unprocessable('assessment_cancelled', 'La verifica è annullata.');
}

/**
 * One grade per student and assessment from the tool: a proposal confirmed earlier whose grade
 * still stands blocks a second one (the teacher cancels that grade first, if it must change).
 */
export async function requireNotGraded(
  tx: TenantTransaction,
  proposal: Pick<Proposal, 'assessmentId' | 'studentId'>,
): Promise<void> {
  const [graded] = await tx
    .select({ id: gradeProposals.id })
    .from(gradeProposals)
    .innerJoin(grades, eq(grades.id, gradeProposals.gradeId))
    .where(
      and(
        eq(gradeProposals.assessmentId, proposal.assessmentId),
        eq(gradeProposals.studentId, proposal.studentId),
        isNull(grades.cancelledAt),
      ),
    )
    .limit(1);
  if (graded)
    throw unprocessable(
      'student_already_graded',
      'Lo studente ha già un voto confermato per questa verifica: annullalo prima di darne un altro.',
    );
}

/** Only the teacher of the assessment confirms or discards: the grade is theirs. */
async function ownAssessment(tx: TenantTransaction, ctx: SchoolContext, id: string) {
  const [assessment] = await tx.select().from(assessments).where(eq(assessments.id, id));
  if (!assessment) throw notFound('assessment_not_found', 'Verifica inesistente.');
  if (assessment.teacherId !== ctx.userId)
    throw forbidden('not_your_assessment', 'Conferma le proposte solo il docente della verifica.');
  return assessment;
}

/** The teacher of the assessment and the presidenza read the proposals, points included. */
async function readableAssessment(tx: TenantTransaction, ctx: SchoolContext, id: string) {
  const [assessment] = await tx.select().from(assessments).where(eq(assessments.id, id));
  if (!assessment) throw notFound('assessment_not_found', 'Verifica inesistente.');
  if (assessment.teacherId !== ctx.userId && !hasAnyRole(ctx, PRESIDENZA_ROLES))
    throw forbidden(
      'proposals_not_visible',
      'Le proposte di voto le vedono solo il docente della verifica e la presidenza.',
    );
  return assessment;
}

function toProposal(row: {
  p: Proposal;
  a: Assessment;
  clientName: string;
  givenName: string;
  familyName: string;
}): GradeProposal {
  const { p, a } = row;
  return {
    id: p.id,
    assessmentId: p.assessmentId,
    classGroupId: a.classGroupId,
    subjectId: a.subjectId,
    date: a.date,
    studentId: p.studentId,
    studentName: `${row.familyName} ${row.givenName}`,
    written: p.written,
    value: Number(p.value),
    comment: p.comment,
    points: p.points === null ? null : Number(p.points),
    maxPoints: p.maxPoints === null ? null : Number(p.maxPoints),
    clientName: row.clientName,
    proposedAt: p.createdAt.toISOString(),
    state: proposalState(p),
    gradeId: p.gradeId,
  };
}
