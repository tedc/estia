import {
  type TenantTransaction,
  tripCompanionCommitments,
  tripCompanionPaperCommitments,
} from '@registro/db';
import { and, inArray, isNull } from 'drizzle-orm';
import type { PaperRecords } from '../common/paper-records';

/** The companions' signed sheets of the duty of supervision (HYB-2), paper records of HYB-1. */
export const PAPER_COMMITMENTS: PaperRecords<typeof tripCompanionPaperCommitments> = {
  table: tripCompanionPaperCommitments,
  target: tripCompanionPaperCommitments.companionId,
};

export interface CommitmentTrace {
  /** The standing tap of the teacher in the register. */
  register: { id: string; at: string } | null;
  /** The standing record of the signed sheet. */
  paper: { id: string; recordedAt: string; recordedBy: string; signedOn: string } | null;
}

const none: CommitmentTrace = { register: null, paper: null };

/** The standing commitments of each companion of a list, in two queries. */
export async function commitmentTraces(
  tx: TenantTransaction,
  companionIds: readonly string[],
): Promise<(companionId: string) => CommitmentTrace> {
  const ids = [...new Set(companionIds)];
  if (ids.length === 0) return () => none;
  const taps = await tx
    .select()
    .from(tripCompanionCommitments)
    .where(
      and(
        inArray(tripCompanionCommitments.companionId, ids),
        isNull(tripCompanionCommitments.cancelledAt),
      ),
    );
  const sheets = await tx
    .select()
    .from(tripCompanionPaperCommitments)
    .where(
      and(
        inArray(tripCompanionPaperCommitments.companionId, ids),
        isNull(tripCompanionPaperCommitments.cancelledAt),
      ),
    );
  return (companionId) => {
    const tap = taps.find((t) => t.companionId === companionId);
    const sheet = sheets.find((p) => p.companionId === companionId);
    return {
      register: tap ? { id: tap.id, at: tap.createdAt.toISOString() } : null,
      paper: sheet
        ? {
            id: sheet.id,
            recordedAt: sheet.createdAt.toISOString(),
            recordedBy: sheet.recordedBy,
            signedOn: sheet.signedOn,
          }
        : null,
    };
  };
}
