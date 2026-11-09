import type { MyReportCardReceipt } from '@registro/contracts';
import {
  reportCardAcknowledgements,
  reportCardPaperReceipts,
  type TenantTransaction,
} from '@registro/db';
import {
  type ActChannel,
  checkReportCardAcknowledgement,
  reportCardReceiptProgress,
} from '@registro/domain';
import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { StudentRelation } from '../common/access';

/**
 * The receipt of the pagelle (HYB-10) as the register knows it: the first confirmation in the
 * register and the standing paper record of each pagella of one scrutinio, by student.
 */
export async function receiptTraces(
  tx: TenantTransaction,
  scrutinyIds: readonly string[],
  studentIds: readonly string[],
) {
  if (scrutinyIds.length === 0 || studentIds.length === 0)
    return { acknowledgements: [], papers: [] };
  const acknowledgements = await tx
    .select()
    .from(reportCardAcknowledgements)
    .where(
      and(
        inArray(reportCardAcknowledgements.scrutinyId, [...scrutinyIds]),
        inArray(reportCardAcknowledgements.studentId, [...studentIds]),
      ),
    )
    .orderBy(asc(reportCardAcknowledgements.createdAt));
  const papers = await tx
    .select()
    .from(reportCardPaperReceipts)
    .where(
      and(
        inArray(reportCardPaperReceipts.scrutinyId, [...scrutinyIds]),
        inArray(reportCardPaperReceipts.studentId, [...studentIds]),
        isNull(reportCardPaperReceipts.cancelledAt),
      ),
    );
  return { acknowledgements, papers };
}

type Traces = Awaited<ReturnType<typeof receiptTraces>>;

/** The first confirmation and the standing paper record of one pagella. */
export function traceOf(traces: Traces, scrutinyId: string, studentId: string) {
  const mine = (r: { scrutinyId: string; studentId: string }) =>
    r.scrutinyId === scrutinyId && r.studentId === studentId;
  return {
    acknowledgement: traces.acknowledgements.find(mine) ?? null,
    paper: traces.papers.find(mine) ?? null,
  };
}

/**
 * What one reader of a student's pagelle sees of their receipt: where it stands, and whether
 * they may still confirm it in the register (a guardian, or the student of age).
 */
export function myReceipt(
  traces: Traces,
  scrutinyId: string,
  studentId: string,
  reader: { userId: string; relation: StudentRelation; adult: boolean },
  channel: ActChannel,
): MyReportCardReceipt {
  const trace = traceOf(traces, scrutinyId, studentId);
  const acknowledgedByMe = traces.acknowledgements.some(
    (a) =>
      a.scrutinyId === scrutinyId &&
      a.studentId === studentId &&
      a.acknowledgedBy === reader.userId,
  );
  const family = reader.relation === 'guardian' || (reader.relation === 'self' && reader.adult);
  return {
    progress: reportCardReceiptProgress(
      {
        acknowledgedAt: trace.acknowledgement?.createdAt.toISOString() ?? null,
        paperAt: trace.paper?.createdAt.toISOString() ?? null,
      },
      channel,
    ),
    acknowledgedByMe,
    mayAcknowledge:
      family && checkReportCardAcknowledgement(channel, { closed: true, acknowledgedByMe }).ok,
  };
}

/** The standing paper receipt of one pagella, or none. */
export async function standingPaperReceipt(
  tx: TenantTransaction,
  scrutinyId: string,
  studentId: string,
) {
  const [row] = await tx
    .select()
    .from(reportCardPaperReceipts)
    .where(
      and(
        eq(reportCardPaperReceipts.scrutinyId, scrutinyId),
        eq(reportCardPaperReceipts.studentId, studentId),
        isNull(reportCardPaperReceipts.cancelledAt),
      ),
    );
  return row ?? null;
}
