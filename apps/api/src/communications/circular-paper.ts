import type { PaperRecord } from '@registro/contracts';
import { communicationPaperReads, type TenantTransaction } from '@registro/db';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { type PaperRecords, standingPaperRecords } from '../common/paper-records';

/** «Firmato sul foglio» of the recipients of one communication (HYB-3), a paper record of HYB-1. */
export function paperReadsOf(
  communicationId: string,
): PaperRecords<typeof communicationPaperReads> {
  return {
    table: communicationPaperReads,
    target: communicationPaperReads.userId,
    scope: eq(communicationPaperReads.communicationId, communicationId),
  };
}

/** The standing paper record of each recipient of a communication, in one query. */
export function standingPaperReads(
  tx: TenantTransaction,
  communicationId: string,
  userIds: readonly string[],
): Promise<(userId: string) => PaperRecord | null> {
  return standingPaperRecords(tx, paperReadsOf(communicationId), userIds);
}

/** When the office recorded my signature on the sheet, for each of these communications. */
export async function myPaperReads(
  tx: TenantTransaction,
  userId: string,
  communicationIds: readonly string[],
): Promise<Map<string, Date>> {
  if (communicationIds.length === 0) return new Map();
  const rows = await tx
    .select({
      communicationId: communicationPaperReads.communicationId,
      createdAt: communicationPaperReads.createdAt,
    })
    .from(communicationPaperReads)
    .where(
      and(
        eq(communicationPaperReads.userId, userId),
        inArray(communicationPaperReads.communicationId, [...new Set(communicationIds)]),
        isNull(communicationPaperReads.cancelledAt),
      ),
    );
  return new Map(rows.map((r) => [r.communicationId, r.createdAt]));
}
