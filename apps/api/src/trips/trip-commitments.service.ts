import { Injectable } from '@nestjs/common';
import type { CancelRequest, CreatedResponse, RecordPaperCommitment } from '@registro/contracts';
import {
  fieldTrips,
  type TenantTransaction,
  tripCompanionCommitments,
  tripCompanionPaperCommitments,
  tripCompanions,
} from '@registro/db';
import { checkPaperCommitment, checkRegisterCommitment, newId } from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import {
  ADMIN_ROLES,
  hasAnyRole,
  PRESIDENZA_ROLES,
  requireAnyRole,
  todayInItaly,
} from '../common/access';
import { SchoolActions } from '../common/actions';
import { forbidden, notFound, unprocessable } from '../common/api-errors';
import { cancelStandingPaperRecord, requirePaperRecord } from '../common/paper-records';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { companionCommitmentPolicyOf } from '../school-settings/criteria';
import { commitmentTraces, PAPER_COMMITMENTS } from './commitment-traces';

const REFUSALS = {
  register_not_used:
    'La scuola raccoglie l’impegno degli accompagnatori sul foglio firmato: lo registra la segreteria.',
  paper_not_used: 'La scuola raccoglie l’impegno degli accompagnatori solo nel registro.',
  trip_cancelled: 'L’uscita è annullata.',
  trip_approved: 'L’uscita è già approvata: l’impegno degli accompagnatori non cambia più.',
  already_committed: 'L’impegno di vigilanza è già preso.',
  already_marked: 'L’impegno di vigilanza è già preso, nel registro o sul foglio.',
  signed_in_future: 'La data del foglio non può essere futura.',
} as const;

/**
 * The duty of supervision of the accompanying teachers (HYB-2, C.M. 291/1992): each companion
 * takes it on with a tap in the register, or by signing the sheet that the office records. The
 * school decides where (`trip_companion_commitment`) and whether the approval waits for it.
 */
@Injectable()
export class TripCommitmentsService {
  constructor(private readonly actions: SchoolActions) {}

  /** The companion themselves, in the register: «Assumo l’obbligo di vigilanza». */
  commit(ctx: SchoolContext, companionId: string): Promise<CreatedResponse> {
    const id = newId('tripCompanionCommitment');
    return this.actions.write(ctx, async (tx) => {
      const { companion, trip } = await this.companion(tx, companionId);
      if (companion.teacherId !== ctx.userId)
        throw forbidden('not_your_commitment', 'L’impegno lo prende l’accompagnatore stesso.');
      const check = checkRegisterCommitment((await companionCommitmentPolicyOf(tx)).channel, {
        committed: await this.committed(tx, companionId),
        tripCancelled: trip.cancelledAt !== null,
        tripApproved: trip.approvedAt !== null,
      });
      if (!check.ok) throw unprocessable(check.reason, REFUSALS[check.reason]);
      await tx.insert(tripCompanionCommitments).values({ id, schoolId: ctx.schoolId, companionId });
      return {
        result: { id },
        record: {
          action: 'field_trip.commitment',
          targetId: id,
          details: { tripId: trip.id, companionId },
        },
      };
    });
  }

  /** Withdrawn by the companion (or the presidenza) with a reason, before the approval. */
  withdraw(
    ctx: SchoolContext,
    companionId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    return this.actions.write(ctx, async (tx) => {
      const { companion, trip } = await this.companion(tx, companionId);
      if (companion.teacherId !== ctx.userId && !hasAnyRole(ctx, PRESIDENZA_ROLES))
        throw forbidden('not_your_commitment', 'L’impegno lo ritira l’accompagnatore stesso.');
      if (trip.approvedAt) throw unprocessable('trip_approved', REFUSALS.trip_approved);
      const [standing] = await tx
        .select({ id: tripCompanionCommitments.id })
        .from(tripCompanionCommitments)
        .where(
          and(
            eq(tripCompanionCommitments.companionId, companionId),
            isNull(tripCompanionCommitments.cancelledAt),
          ),
        );
      if (!standing)
        throw notFound('commitment_not_found', 'L’impegno non è stato preso nel registro.');
      await tx
        .update(tripCompanionCommitments)
        .set(cancellationBy(ctx, input.reason))
        .where(eq(tripCompanionCommitments.id, standing.id));
      return {
        result: { id: standing.id },
        record: {
          action: 'field_trip.commitment_cancel',
          targetId: standing.id,
          details: { tripId: trip.id, companionId, reason: input.reason },
        },
      };
    });
  }

  /** The office records the sheet the companion signed, with the date written on it. */
  recordPaper(
    ctx: SchoolContext,
    companionId: string,
    input: RecordPaperCommitment,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    const id = newId('tripCompanionPaperCommitment');
    return this.actions.write(ctx, async (tx) => {
      const { trip } = await this.companion(tx, companionId);
      requirePaperRecord(
        checkPaperCommitment((await companionCommitmentPolicyOf(tx)).channel, {
          committed: await this.committed(tx, companionId),
          tripCancelled: trip.cancelledAt !== null,
          tripApproved: trip.approvedAt !== null,
          signedOn: input.signedOn,
          on: todayInItaly(),
        }),
        REFUSALS,
      );
      await tx.insert(tripCompanionPaperCommitments).values({
        id,
        schoolId: ctx.schoolId,
        companionId,
        signedOn: input.signedOn,
        recordedBy: ctx.userId,
      });
      return {
        result: { id },
        record: {
          action: 'field_trip.paper_commitment',
          targetId: id,
          details: { tripId: trip.id, companionId, signedOn: input.signedOn },
        },
      };
    });
  }

  /** A sheet recorded by mistake: cancelled with a reason, before the approval. */
  cancelPaper(
    ctx: SchoolContext,
    companionId: string,
    input: CancelRequest,
  ): Promise<CreatedResponse> {
    requireAnyRole(ctx, ADMIN_ROLES);
    return this.actions.write(ctx, async (tx) => {
      const { trip } = await this.companion(tx, companionId);
      if (trip.approvedAt) throw unprocessable('trip_approved', REFUSALS.trip_approved);
      const recordId = await cancelStandingPaperRecord(
        tx,
        ctx,
        PAPER_COMMITMENTS,
        companionId,
        input.reason,
        {
          code: 'paper_commitment_not_found',
          message: 'Per questo accompagnatore non c’è un foglio registrato.',
        },
      );
      return {
        result: { id: recordId },
        record: {
          action: 'field_trip.paper_commitment_cancel',
          targetId: recordId,
          details: { tripId: trip.id, companionId, reason: input.reason },
        },
      };
    });
  }

  /** A standing commitment of the companion, in the register or on paper. */
  private async committed(tx: TenantTransaction, companionId: string) {
    const trace = (await commitmentTraces(tx, [companionId]))(companionId);
    return trace.register !== null || trace.paper !== null;
  }

  private async companion(tx: TenantTransaction, companionId: string) {
    const [row] = await tx
      .select({ companion: tripCompanions, trip: fieldTrips })
      .from(tripCompanions)
      .innerJoin(fieldTrips, eq(fieldTrips.id, tripCompanions.tripId))
      .where(eq(tripCompanions.id, companionId));
    if (!row || row.companion.cancelledAt)
      throw notFound('trip_companion_not_found', 'Accompagnatore inesistente.');
    return row;
  }
}
