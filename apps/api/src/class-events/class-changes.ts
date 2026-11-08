import {
  classEvents,
  classGroups,
  communicationRecipients,
  communications,
  type TenantTransaction,
} from '@registro/db';
import { classChangeNotice, newId } from '@registro/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { unprocessable } from '../common/api-errors';
import { notify } from '../common/notify';
import { resolveAudience } from '../communications/audience';
import { cancellationBy } from '../register/cancellation';
import type { SchoolContext } from '../school-context/school-context';
import { coverOptionsOf } from '../school-settings/criteria';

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
  const noticeId = change.notifyFamilies ? await sendClassChangeNotice(tx, ctx, change) : null;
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

/**
 * The notice of a late entry or an early exit to the families and the students of the class, with
 * read receipts; withdraws the earlier ones of the same kind that day. Null with nobody to tell.
 */
async function sendClassChangeNotice(
  tx: TenantTransaction,
  ctx: SchoolContext,
  change: {
    classGroupId: string;
    className: string;
    date: string;
    kind: ClassChangeKind;
    atSlot: number;
  },
): Promise<string | null> {
  const include = ['guardians', 'students'] as const;
  const recipients = await resolveAudience(
    tx,
    { scope: 'class', classGroupId: change.classGroupId, include: [...include] },
    change.date,
  );
  if (recipients.length === 0) return null;
  await withdrawEarlierNotices(tx, ctx, change);
  const noticeId = newId('communication');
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
  await tx
    .insert(communicationRecipients)
    .values(
      recipients.map((userId) => ({ schoolId: ctx.schoolId, communicationId: noticeId, userId })),
    );
  await notify(tx, ctx.userId, ctx.schoolId, {
    kind: 'communication',
    targetId: noticeId,
    userIds: recipients,
  });
  return noticeId;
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

const isClassChange = (kind: string): kind is ClassChangeKind =>
  kind === 'late_entry' || kind === 'early_exit';

/**
 * Takes back a late entry or an early exit: its annotation, and its notice to the families if
 * still standing. They build on each other, so only the outermost of the day goes back (the
 * latest hour of entry, the earliest of exit): otherwise the class would enter, leave and come
 * back. If earlier ones still stand, the families get a new notice with the hour that now holds
 * (the one just given back), when the school tells them. Inside the caller's transaction.
 */
export async function cancelClassChange(
  tx: TenantTransaction,
  ctx: SchoolContext,
  classEventId: string,
  reason: string,
) {
  const [row] = await tx
    .select()
    .from(classEvents)
    .where(and(eq(classEvents.id, classEventId), isNull(classEvents.cancelledAt)));
  if (!row) return;
  const kind = row.kind;
  const others = isClassChange(kind)
    ? (
        await tx
          .select()
          .from(classEvents)
          .where(
            and(
              eq(classEvents.classGroupId, row.classGroupId),
              eq(classEvents.date, row.date),
              eq(classEvents.kind, kind),
              isNull(classEvents.cancelledAt),
            ),
          )
      ).filter((e) => e.id !== row.id)
    : [];
  const slot = row.fromSlot ?? 0;
  const outward = (e: { fromSlot: number | null }) =>
    kind === 'late_entry' ? (e.fromSlot ?? 0) > slot : (e.fromSlot ?? 13) < slot;
  if (others.some(outward))
    throw unprocessable(
      'class_change_not_outermost',
      kind === 'late_entry'
        ? 'C’è un’entrata posticipata più tarda: annulla prima quella.'
        : 'C’è un’uscita anticipata più presto: annulla prima quella.',
    );
  await tx
    .update(classEvents)
    .set(cancellationBy(ctx, reason))
    .where(eq(classEvents.id, classEventId));
  if (row.noticeId)
    await tx
      .update(communications)
      .set(cancellationBy(ctx, reason))
      .where(and(eq(communications.id, row.noticeId), isNull(communications.cancelledAt)));
  if (!isClassChange(kind) || others.length === 0) return;
  if (!(await coverOptionsOf(tx)).notifyFamilies) return;
  const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, row.classGroupId));
  if (!cls) return;
  // The new outermost change carries the notice that now holds.
  const outermost = others.reduce((a, b) =>
    kind === 'late_entry'
      ? (b.fromSlot ?? 0) > (a.fromSlot ?? 0)
        ? b
        : a
      : (b.fromSlot ?? 13) < (a.fromSlot ?? 13)
        ? b
        : a,
  );
  const noticeId = await sendClassChangeNotice(tx, ctx, {
    classGroupId: row.classGroupId,
    className: `${cls.level}ª ${cls.section}`,
    date: row.date,
    kind,
    atSlot: slot,
  });
  if (noticeId)
    await tx.update(classEvents).set({ noticeId }).where(eq(classEvents.id, outermost.id));
}
