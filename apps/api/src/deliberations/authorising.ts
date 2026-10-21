import {
  bodyMeetings,
  collegialBodies,
  deliberationLinks,
  deliberations,
  type TenantTransaction,
} from '@registro/db';
import type { BodyKind, DeliberationLinkKind } from '@registro/domain';
import { deliberationReference, newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { notFound, unprocessable } from '../common/api-errors';
import type { SchoolContext } from '../school-context/school-context';

/**
 * A deliberation that authorises an act: of one of the given bodies, approved, not annulled.
 * Returns how it is cited.
 */
export async function requireAuthorisingDeliberation(
  tx: TenantTransaction,
  id: string,
  kinds: readonly BodyKind[],
): Promise<{ id: string; reference: string }> {
  const [row] = await tx
    .select({ d: deliberations, kind: collegialBodies.kind, at: bodyMeetings.scheduledAt })
    .from(deliberations)
    .innerJoin(collegialBodies, eq(collegialBodies.id, deliberations.bodyId))
    .innerJoin(bodyMeetings, eq(bodyMeetings.id, deliberations.meetingId))
    .where(eq(deliberations.id, id));
  if (!row) throw notFound('deliberation_not_found', 'Delibera inesistente.');
  if (row.d.cancelledAt) throw unprocessable('deliberation_annulled', 'La delibera è annullata.');
  if (!kinds.includes(row.kind))
    throw unprocessable(
      'deliberation_wrong_body',
      'Questo atto lo autorizza una delibera di un altro organo.',
    );
  if (row.d.outcome !== 'approved')
    throw unprocessable('deliberation_not_approved', 'La delibera citata non è stata approvata.');
  return { id, reference: deliberationReference(row.d.number, todayInItaly(row.at)) };
}

/** The link from the deliberation to the act it authorises, written with the act. */
export async function linkDeliberation(
  tx: TenantTransaction,
  ctx: SchoolContext,
  deliberationId: string,
  kind: DeliberationLinkKind,
  targetId: string,
): Promise<void> {
  await tx.insert(deliberationLinks).values({
    id: newId('deliberationLink'),
    schoolId: ctx.schoolId,
    deliberationId,
    kind,
    targetId,
    createdBy: ctx.userId,
  });
}
