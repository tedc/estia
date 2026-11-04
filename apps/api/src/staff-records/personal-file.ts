import { protocolFileEntries, protocolFiles, type TenantTransaction } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import type { SchoolContext } from '../school-context/school-context';

/**
 * Files a protocol entry about a person in their personal file (fascicolo personale), when the
 * office has opened one and it is not closed: the requests of the personnel desk, the decisions,
 * the appointments land there by themselves. Nothing happens without a personal file.
 */
export async function fileForStaff(
  tx: TenantTransaction,
  ctx: SchoolContext,
  userId: string,
  entryId: string,
): Promise<void> {
  const [file] = await tx
    .select({ id: protocolFiles.id })
    .from(protocolFiles)
    .where(and(eq(protocolFiles.staffUserId, userId), isNull(protocolFiles.closedAt)));
  if (!file) return;
  await tx.insert(protocolFileEntries).values({
    id: newId('protocolFileEntry'),
    schoolId: ctx.schoolId,
    fileId: file.id,
    entryId,
    addedBy: ctx.userId,
  });
}
