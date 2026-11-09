import type { ConsentPaperAnswer } from '@registro/contracts';
import { consentPaperAnswers, guardianships, type TenantTransaction, users } from '@registro/db';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { guardianMayAct } from '../common/guardians';
import type { PaperRecords } from '../common/paper-records';

/** The slips signed on paper of the forms (HYB-2), as paper records of HYB-1: one per answer. */
export const PAPER_ANSWERS: PaperRecords<typeof consentPaperAnswers> = {
  table: consentPaperAnswers,
  target: consentPaperAnswers.responseId,
};

/**
 * The standing slip of each answer of a list, with the date on the sheet and who signed it, in
 * two queries: the lookup answers null for an answer given in the register.
 */
export async function paperAnswersOf(
  tx: TenantTransaction,
  responseIds: readonly string[],
): Promise<(responseId: string) => ConsentPaperAnswer | null> {
  const ids = [...new Set(responseIds)];
  if (ids.length === 0) return () => null;
  const rows = await tx
    .select()
    .from(consentPaperAnswers)
    .where(
      and(inArray(consentPaperAnswers.responseId, ids), isNull(consentPaperAnswers.cancelledAt)),
    );
  const guardianIds = [
    ...new Set(rows.flatMap((r) => [r.guardianId, r.secondGuardianId]).filter((g) => g !== null)),
  ] as string[];
  const names = new Map(
    (guardianIds.length
      ? await tx
          .select({ id: users.id, name: users.displayName })
          .from(users)
          .where(inArray(users.id, guardianIds))
      : []
    ).map((u) => [u.id, u.name]),
  );
  const byResponse = new Map(
    rows.map((r) => [
      r.responseId,
      {
        id: r.id,
        recordedAt: r.createdAt.toISOString(),
        recordedBy: r.recordedBy,
        signedOn: r.signedOn,
        signer: r.signer === 'self' ? ('self' as const) : ('guardian' as const),
        guardianNames: [r.guardianId, r.secondGuardianId]
          .filter((g) => g !== null)
          .map((g) => names.get(g as string) ?? ''),
      },
    ]),
  );
  return (responseId) => byResponse.get(responseId) ?? null;
}

/** The guardians who may act for a student on a day (the ones who may sign the slip). */
export async function eligibleGuardians(
  tx: TenantTransaction,
  studentId: string,
  on: string,
): Promise<{ id: string; displayName: string }[]> {
  const links = await tx
    .select({ id: guardianships.userId, displayName: users.displayName })
    .from(guardianships)
    .innerJoin(users, eq(users.id, guardianships.userId))
    .where(and(eq(guardianships.studentId, studentId), eq(guardianships.accessDenied, false)));
  const unique = [...new Map(links.map((l) => [l.id, l])).values()];
  const result: { id: string; displayName: string }[] = [];
  for (const g of unique)
    if (await guardianMayAct(tx, g.id, studentId, 'record', on)) result.push(g);
  return result.sort((x, y) => x.displayName.localeCompare(y.displayName, 'it'));
}
