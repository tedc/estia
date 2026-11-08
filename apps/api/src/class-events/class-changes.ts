import {
  classEvents,
  communicationRecipients,
  communications,
  type TenantTransaction,
} from '@registro/db';
import { classChangeNotice, newId } from '@registro/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { notify } from '../common/notify';
import { resolveAudience } from '../communications/audience';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';

export type ClassChangeKind = 'late_entry' | 'early_exit';

/**
 * A late entry or an early exit of a class decided that morning by the presidenza (SUB-6): an
 * annotation of the class register in that hour, and, if the school wants it, a communication to
 * the families and the students of the class with its read receipts. Replaces the notice of the
 * same kind given earlier that day to the class (one entry hour, one exit hour). Inside the
 * caller's transaction; the caller writes the audit row.
 */
export async function recordClassChange(
  tx: TenantTransaction,
  ctx: SchoolContext,
  change: {
    classGroupId: string;
    className: string;
    date: string;
    kind: ClassChangeKind;
    slot: number;
    /** The hour the class now enters at, or leaves after (`classChangeSlot`). */
    atSlot: number;
    notifyFamilies: boolean;
  },
): Promise<{ classEventId: string; noticeId: string | null }> {
  const classEventId = newId('classEvent');
  let noticeId: string | null = null;
  if (change.notifyFamilies) {
    const include = ['guardians', 'students'] as const;
    const recipients = await resolveAudience(
      tx,
      { scope: 'class', classGroupId: change.classGroupId, include: [...include] },
      change.date,
    );
    if (recipients.length > 0) {
      await withdrawEarlierNotices(tx, ctx, change);
      noticeId = newId('communication');
      const notice = classChangeNotice(change);
      await tx.insert(communications).values({
        id: noticeId,
        schoolId: ctx.schoolId,
        authorId: ctx.userId,
        scope: 'class',
        classGroupId: change.classGroupId,
        audience: { classGroupId: change.classGroupId, include: [...include] },
        title: notice.title,
        body: notice.body,
      });
      await tx.insert(communicationRecipients).values(
        recipients.map((userId) => ({
          schoolId: ctx.schoolId,
          communicationId: noticeId as string,
          userId,
        })),
      );
      await notify(tx, ctx.userId, ctx.schoolId, {
        kind: 'communication',
        targetId: noticeId,
        userIds: recipients,
      });
    }
  }
  await tx.insert(classEvents).values({
    id: classEventId,
    schoolId: ctx.schoolId,
    classGroupId: change.classGroupId,
    date: change.date,
    kind: change.kind,
    fromSlot: change.slot,
    toSlot: change.slot,
    noticeId,
    authorId: ctx.userId,
  });
  return { classEventId, noticeId };
}

/** The earlier notices of the same kind to the class that day: the new one says the new hour. */
async function withdrawEarlierNotices(
  tx: TenantTransaction,
  ctx: SchoolContext,
  change: { classGroupId: string; date: string; kind: ClassChangeKind },
) {
  const earlier = (
    await tx
      .select({ noticeId: classEvents.noticeId })
      .from(classEvents)
      .where(
        and(
          eq(classEvents.classGroupId, change.classGroupId),
          eq(classEvents.date, change.date),
          eq(classEvents.kind, change.kind),
          isNull(classEvents.cancelledAt),
        ),
      )
  )
    .map((r) => r.noticeId)
    .filter((id): id is string => id !== null);
  if (earlier.length === 0) return;
  await tx
    .update(communications)
    .set(cancellationBy(ctx, 'Sostituita da un avviso più recente'))
    .where(and(inArray(communications.id, earlier), isNull(communications.cancelledAt)));
}

/**
 * Takes back a late entry or an early exit: its annotation, and its notice to the families if
 * still standing. Inside the caller's transaction.
 */
export async function cancelClassChange(
  tx: TenantTransaction,
  ctx: SchoolContext,
  classEventId: string,
  reason: string,
) {
  const [row] = await tx
    .select({ noticeId: classEvents.noticeId })
    .from(classEvents)
    .where(and(eq(classEvents.id, classEventId), isNull(classEvents.cancelledAt)));
  if (!row) return;
  await tx
    .update(classEvents)
    .set(cancellationBy(ctx, reason))
    .where(eq(classEvents.id, classEventId));
  if (row.noticeId)
    await tx
      .update(communications)
      .set(cancellationBy(ctx, reason))
      .where(and(eq(communications.id, row.noticeId), isNull(communications.cancelledAt)));
}
