import {
  classEvents,
  classGroups,
  communicationRecipients,
  communications,
  type TenantTransaction,
  timetableEntries,
} from '@registro/db';
import {
  classChangeCancelledNotice,
  classChangeHour,
  classChangeNotice,
  entriesOn,
  newId,
} from '@registro/domain';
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
function sendClassChangeNotice(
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
  return sendClassNotice(tx, ctx, change, classChangeNotice(change), change.className);
}

/**
 * A notice to the families and the students of the class, with read receipts and a notification:
 * of a change (with `withdrawFor` the class name: withdrawing the earlier ones of its kind that
 * day), or of a change taken back (SUB-8). Null with nobody to tell.
 */
async function sendClassNotice(
  tx: TenantTransaction,
  ctx: SchoolContext,
  change: { classGroupId: string; date: string; kind: ClassChangeKind },
  notice: { title: string; body: string },
  withdrawFor: string | null,
): Promise<string | null> {
  const include = ['guardians', 'students'] as const;
  const recipients = await resolveAudience(
    tx,
    { scope: 'class', classGroupId: change.classGroupId, include: [...include] },
    change.date,
  );
  if (recipients.length === 0) return null;
  if (withdrawFor !== null)
    await withdrawEarlierNotices(tx, ctx, { ...change, className: withdrawFor });
  const noticeId = newId('communication');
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

/** The hours of the class in its weekly timetable on `date`, for `classChangeHour`. */
export async function timetableSlotsOf(tx: TenantTransaction, classGroupId: string, date: string) {
  const entries = await tx
    .select()
    .from(timetableEntries)
    .where(eq(timetableEntries.classGroupId, classGroupId));
  return entriesOn(entries, date).map((e) => e.slot);
}

/** The standing late entries (or early exits) of the class that day. */
function standingChanges(
  tx: TenantTransaction,
  change: { classGroupId: string; date: string; kind: ClassChangeKind },
) {
  return tx
    .select()
    .from(classEvents)
    .where(
      and(
        eq(classEvents.classGroupId, change.classGroupId),
        eq(classEvents.date, change.date),
        eq(classEvents.kind, change.kind),
        isNull(classEvents.cancelledAt),
      ),
    );
}

const spanOf = (e: { fromSlot: number | null; toSlot: number | null }) => ({
  fromSlot: e.fromSlot ?? 1,
  toSlot: e.toSlot ?? e.fromSlot ?? 12,
});

/**
 * A late entry or an early exit written from the list of the class's annotations (`POST
 * class-events`), not from the cover dashboard (SUB-8): the families and the students get the
 * same notice, with the hour the class now enters at or leaves after, if the school tells them.
 * The annotation is already inserted (`classEventId`); the notice is linked to it. Inside the
 * caller's transaction; null when nobody is told.
 */
export async function noticeOfClassChange(
  tx: TenantTransaction,
  ctx: SchoolContext,
  classEventId: string,
): Promise<string | null> {
  const [row] = await tx.select().from(classEvents).where(eq(classEvents.id, classEventId));
  if (!row || !isClassChange(row.kind)) return null;
  if (!(await coverOptionsOf(tx)).notifyFamilies) return null;
  const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, row.classGroupId));
  if (!cls) return null;
  const change = { classGroupId: row.classGroupId, date: row.date, kind: row.kind };
  const spans = (await standingChanges(tx, change)).map(spanOf);
  const noticeId = await sendClassChangeNotice(tx, ctx, {
    ...change,
    className: `${cls.level}ª ${cls.section}`,
    atSlot: classChangeHour(
      row.kind,
      spans,
      await timetableSlotsOf(tx, row.classGroupId, row.date),
    ),
  });
  if (noticeId) await tx.update(classEvents).set({ noticeId }).where(eq(classEvents.id, row.id));
  return noticeId;
}

/**
 * The earlier notices of the same kind to the class that day: the new one says the new hour. Also
 * the standing notice that such a change was taken back (SUB-8), which no annotation links: it is
 * found by the class and its title, so the families never keep «annullata» next to the new hour.
 */
async function withdrawEarlierNotices(
  tx: TenantTransaction,
  ctx: SchoolContext,
  change: { classGroupId: string; className: string; date: string; kind: ClassChangeKind },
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
  const takenBack = await tx
    .select({ id: communications.id })
    .from(communications)
    .where(
      and(
        eq(communications.scope, 'class'),
        eq(communications.classGroupId, change.classGroupId),
        eq(communications.title, classChangeCancelledNotice(change).title),
        isNull(communications.cancelledAt),
      ),
    );
  earlier.push(...takenBack.map((r) => r.id));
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
 * (the one just given back), when the school tells them; if none is left and they had been told,
 * they get a notice that the change is taken back (SUB-8). Inside the caller's transaction; the
 * new notice, if any, for the caller's audit row.
 */
export async function cancelClassChange(
  tx: TenantTransaction,
  ctx: SchoolContext,
  classEventId: string,
  reason: string,
): Promise<{ noticeId: string | null }> {
  const none = { noticeId: null };
  const [row] = await tx
    .select()
    .from(classEvents)
    .where(and(eq(classEvents.id, classEventId), isNull(classEvents.cancelledAt)));
  if (!row) return none;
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
  if (!isClassChange(kind)) return none;
  if (!(await coverOptionsOf(tx)).notifyFamilies) return none;
  const [cls] = await tx.select().from(classGroups).where(eq(classGroups.id, row.classGroupId));
  if (!cls) return none;
  const className = `${cls.level}ª ${cls.section}`;
  if (others.length === 0) {
    // The families had been told: now they are told the class keeps its timetable (SUB-8).
    if (!row.noticeId) return none;
    const noticeId = await sendClassNotice(
      tx,
      ctx,
      { classGroupId: row.classGroupId, date: row.date, kind },
      classChangeCancelledNotice({ kind, className, date: row.date }),
      null,
    );
    return { noticeId };
  }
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
    className,
    date: row.date,
    kind,
    // The hour that now holds, by the hours still away and the class's timetable.
    atSlot: classChangeHour(
      kind,
      others.map(spanOf),
      await timetableSlotsOf(tx, row.classGroupId, row.date),
    ),
  });
  if (noticeId)
    await tx.update(classEvents).set({ noticeId }).where(eq(classEvents.id, outermost.id));
  return { noticeId };
}
