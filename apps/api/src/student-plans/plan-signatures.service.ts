import { Injectable } from '@nestjs/common';
import type { CancelRequest, CreatedResponse, RecordPlanPaperSignature } from '@registro/contracts';
import {
  studentPlanApprovals,
  studentPlanPaperSignatures,
  studentPlanSignatures,
  studentPlans,
  type TenantTransaction,
} from '@registro/db';
import {
  checkPlanPaperSignature,
  expectedPlanSigners,
  isAdult,
  newId,
  STUDENT_SIGNER_KEY,
} from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { requireSpecialData, todayInItaly } from '../common/access';
import { SchoolActions } from '../common/actions';
import { notFound, unprocessable } from '../common/api-errors';
import { requirePaperRecord } from '../common/paper-records';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { planSignatureChannels, planSignaturePolicyOf } from '../school-settings/criteria';
import { expectedGuardians, paperSignerKey, studentOf } from './plan-signatures';

const KIND_LABELS = { pei: 'il PEI', pdp: 'il PDP', pfi: 'il PFI', pfp: 'il PFP' } as const;

const PAPER_REFUSALS = {
  plan_not_approved: 'Si firma una versione approvata.',
  not_a_signer:
    'Firma chi firma il piano: un genitore, lo studente per il suo PFI o PFP e, da maggiorenne, per ogni suo piano.',
  signed_in_register: 'Ha già firmato nel registro: annulla prima quella firma, se è sbagliata.',
  signed_in_future: 'La data del foglio non può essere futura.',
  signed_before_approval: 'La data del foglio non può essere prima dell’approvazione.',
  already_marked: 'La firma su carta è già registrata: annullala prima, se è sbagliata.',
} as const;

/**
 * PEI, PDP, PFI and PFP signed on paper (HYB-6): who keeps special-category data records that a
 * guardian, or the student, signed the printed version, on the date of the sheet; a mistaken
 * record, or a mistaken signature in the register, is cancelled with a reason, never deleted.
 * Every act is in `audit_log`; the scanned sheet is an optional attachment of the plan.
 */
@Injectable()
export class PlanSignaturesService {
  constructor(private readonly actions: SchoolActions) {}

  recordPaper(
    ctx: SchoolContext,
    planId: string,
    input: RecordPlanPaperSignature,
  ): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    const id = newId('planPaperSignature');
    return this.actions.write(ctx, async (tx) => {
      const plan = await planOf(tx, planId);
      const [approval] = await tx
        .select({ decidedOn: studentPlanApprovals.decidedOn })
        .from(studentPlanApprovals)
        .where(
          and(eq(studentPlanApprovals.planId, planId), isNull(studentPlanApprovals.cancelledAt)),
        );
      const policy = await planSignatureChannels(tx);
      const student = await studentOf(tx, plan.studentId);
      const signers = expectedPlanSigners(
        plan.kind,
        await expectedGuardians(tx, plan.studentId),
        student ? isAdult(student.birthDate, todayInItaly()) : false,
        await planSignaturePolicyOf(tx),
      );
      const signerUserId = input.signerRole === 'guardian' ? (input.signerUserId ?? null) : null;
      const key = paperSignerKey({ signerRole: input.signerRole, signerUserId });
      // In the register the student signs with their own account, a guardian with theirs.
      const registerUserId = key === STUDENT_SIGNER_KEY ? (student?.userId ?? null) : key;
      const inRegister = registerUserId
        ? await tx
            .select({ id: studentPlanSignatures.id })
            .from(studentPlanSignatures)
            .where(
              and(
                eq(studentPlanSignatures.planId, planId),
                eq(studentPlanSignatures.userId, registerUserId),
                isNull(studentPlanSignatures.cancelledAt),
              ),
            )
        : [];
      const marked = await tx
        .select({ id: studentPlanPaperSignatures.id })
        .from(studentPlanPaperSignatures)
        .where(
          and(
            eq(studentPlanPaperSignatures.planId, planId),
            eq(studentPlanPaperSignatures.signerRole, input.signerRole),
            signerUserId
              ? eq(studentPlanPaperSignatures.signerUserId, signerUserId)
              : isNull(studentPlanPaperSignatures.signerUserId),
            isNull(studentPlanPaperSignatures.cancelledAt),
          ),
        );
      requirePaperRecord(
        checkPlanPaperSignature(policy[plan.kind], {
          approvedOn: approval?.decidedOn ?? null,
          isSigner: signers.some((s) => s.key === key),
          signedInRegister: inRegister.length > 0,
          marked: marked.length > 0,
          signedOn: input.signedOn,
          today: todayInItaly(),
        }),
        { ...PAPER_REFUSALS, paper_not_used: paperNotUsed(plan.kind) },
      );
      // A second standing record is refused by a unique index too (409).
      await tx.insert(studentPlanPaperSignatures).values({
        id,
        schoolId: ctx.schoolId,
        planId,
        signerRole: input.signerRole,
        signerUserId,
        kind: input.kind,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'student_plan.paper_sign',
          targetId: planId,
          details: {
            paperSignatureId: id,
            studentId: plan.studentId,
            kind: plan.kind,
            version: plan.version,
            signerRole: input.signerRole,
            signerUserId,
            signature: input.kind,
            signedOn: input.signedOn,
          },
        },
      };
    });
  }

  /** «Firmato su carta» recorded by mistake: cancelled with a reason, never deleted. */
  cancelPaper(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(studentPlanPaperSignatures)
        .where(eq(studentPlanPaperSignatures.id, id));
      if (!row) throw notFound('plan_paper_signature_not_found', 'Firma su carta inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Già annullata.');
      await tx
        .update(studentPlanPaperSignatures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentPlanPaperSignatures.id, id));
      return {
        result: { id },
        record: {
          action: 'student_plan.paper_sign_cancel',
          targetId: row.planId,
          details: { paperSignatureId: id, reason: input.reason },
        },
      };
    });
  }

  /** A signature in the register given by mistake: cancelled with a reason, never deleted. */
  cancelRegister(ctx: SchoolContext, id: string, input: CancelRequest): Promise<CreatedResponse> {
    requireSpecialData(ctx);
    return this.actions.write(ctx, async (tx) => {
      const [row] = await tx
        .select()
        .from(studentPlanSignatures)
        .where(eq(studentPlanSignatures.id, id));
      if (!row) throw notFound('plan_signature_not_found', 'Firma inesistente.');
      if (row.cancelledAt) throw unprocessable('already_cancelled', 'Già annullata.');
      await tx
        .update(studentPlanSignatures)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(studentPlanSignatures.id, id));
      return {
        result: { id },
        record: {
          action: 'student_plan.sign_cancel',
          targetId: row.planId,
          details: { signatureId: id, userId: row.userId, reason: input.reason },
        },
      };
    });
  }
}

const paperNotUsed = (kind: keyof typeof KIND_LABELS) =>
  `La scuola raccoglie la firma per ${KIND_LABELS[kind]} solo nel registro: cambia la scelta in «Firme di PEI, PDP, PFI e PFP».`;

async function planOf(tx: TenantTransaction, planId: string) {
  const [plan] = await tx.select().from(studentPlans).where(eq(studentPlans.id, planId));
  if (!plan) throw notFound('student_plan_not_found', 'Documento inesistente.');
  return plan;
}
