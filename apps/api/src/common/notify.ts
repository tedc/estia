import {
  guardianships,
  memberships,
  notificationOutbox,
  notificationPreferences,
  schoolNotificationDefaults,
  schools,
  students,
  type TenantTransaction,
} from '@registro/db';
import {
  digestDate,
  effectiveMode,
  isAdult,
  NOTIFICATION_CHANNELS,
  type NotificationKind,
  type NotificationPreference,
  newId,
} from '@registro/domain';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { clockInItaly, todayInItaly } from './access';
import { guardedStudents } from './guardians';

/**
 * Without the people whose only roles in this school wait for their consent (SEC-8): no message
 * of a school reaches a person before they accept it. They stay among the recipients (the school
 * must not learn from a count that the account existed); they only get no notice.
 */
async function reachable(tx: TenantTransaction, userIds: string[]): Promise<string[]> {
  if (userIds.length === 0) return userIds;
  const rows = await tx
    .select({
      userId: memberships.userId,
      invitedAt: memberships.invitedAt,
      acceptedAt: memberships.acceptedAt,
    })
    .from(memberships)
    .where(inArray(memberships.userId, userIds));
  const inForce = new Set(rows.filter((r) => !r.invitedAt || r.acceptedAt).map((r) => r.userId));
  const waiting = new Set(rows.filter((r) => r.invitedAt && !r.acceptedAt).map((r) => r.userId));
  return userIds.filter((u) => inForce.has(u) || !waiting.has(u));
}

export interface NotificationEvent {
  kind: NotificationKind;
  /** The act it is about. */
  targetId: string;
  studentId?: string | null;
  userIds: readonly string[];
}

/**
 * The modes the school of the transaction chose for whoever has not chosen (CONF-3): only the
 * kinds and channels it decided; for the others the register's suggestion applies.
 */
export async function schoolNotificationDefaultsOf(
  tx: TenantTransaction,
): Promise<NotificationPreference[]> {
  return tx
    .select({
      kind: schoolNotificationDefaults.kind,
      channel: schoolNotificationDefaults.channel,
      mode: schoolNotificationDefaults.mode,
    })
    .from(schoolNotificationDefaults);
}

/**
 * Queues a notification for some people, in the caller's transaction: one outbox row per person
 * and channel, as their preferences say (off, now, or in the daily digest), else as the school
 * decided, else as the register suggests. Never the author.
 */
export async function notify(
  tx: TenantTransaction,
  authorId: string,
  schoolId: string,
  event: NotificationEvent,
): Promise<number> {
  const userIds = await reachable(
    tx,
    [...new Set(event.userIds)].filter((u) => u !== authorId),
  );
  if (userIds.length === 0) return 0;
  const preferences = await tx
    .select()
    .from(notificationPreferences)
    .where(inArray(notificationPreferences.userId, userIds));
  const schoolDefaults = await schoolNotificationDefaultsOf(tx);
  const [school] = await tx.select({ digestTime: schools.digestTime }).from(schools);
  const now = new Date();
  const digestOn = digestDate(todayInItaly(now), clockInItaly(now), school?.digestTime ?? '18:00');
  const rows = userIds.flatMap((userId) =>
    NOTIFICATION_CHANNELS.flatMap((channel) => {
      const mode = effectiveMode(
        preferences.filter((p) => p.userId === userId),
        event.kind,
        channel,
        schoolDefaults,
      );
      if (mode === 'off') return [];
      return [
        {
          id: newId('notification'),
          schoolId,
          userId,
          kind: event.kind,
          channel,
          targetId: event.targetId,
          studentId: event.studentId ?? null,
          mode,
          digestOn: mode === 'digest' ? digestOn : null,
        },
      ];
    }),
  );
  if (rows.length) await tx.insert(notificationOutbox).values(rows);
  return rows.length;
}

/**
 * Queues a reminder for some people, to be sent not before `scheduledFor` (MEE-3: the day before a
 * meeting). Unlike `notify`, the author is reminded too: a guardian who booked hears of their own
 * meeting. Only on the channels where the person hears of this kind at once: a reminder waiting
 * for the evening digest could come after the act it recalls.
 */
export async function remind(
  tx: TenantTransaction,
  schoolId: string,
  event: NotificationEvent,
  scheduledFor: Date,
): Promise<number> {
  const userIds = [...new Set(event.userIds)];
  if (userIds.length === 0) return 0;
  const preferences = await tx
    .select()
    .from(notificationPreferences)
    .where(inArray(notificationPreferences.userId, userIds));
  const schoolDefaults = await schoolNotificationDefaultsOf(tx);
  const rows = userIds.flatMap((userId) =>
    NOTIFICATION_CHANNELS.filter(
      (channel) =>
        effectiveMode(
          preferences.filter((p) => p.userId === userId),
          event.kind,
          channel,
          schoolDefaults,
        ) === 'immediate',
    ).map((channel) => ({
      id: newId('notification'),
      schoolId,
      userId,
      kind: event.kind,
      channel,
      targetId: event.targetId,
      studentId: event.studentId ?? null,
      mode: 'immediate' as const,
      scheduledFor,
    })),
  );
  if (rows.length) await tx.insert(notificationOutbox).values(rows);
  return rows.length;
}

/**
 * Drops the reminders still waiting for some acts (a booking cancelled): `skipped`, never
 * deleted, so the outbox keeps what was queued and why it was not sent.
 */
export async function dropReminders(
  tx: TenantTransaction,
  kind: NotificationKind,
  targetIds: readonly string[],
  reason: string,
): Promise<void> {
  if (targetIds.length === 0) return;
  await tx
    .update(notificationOutbox)
    .set({ status: 'skipped', lastError: reason })
    .where(
      and(
        eq(notificationOutbox.kind, kind),
        inArray(notificationOutbox.targetId, [...targetIds]),
        eq(notificationOutbox.status, 'pending'),
        isNotNull(notificationOutbox.scheduledFor),
      ),
    );
}

/**
 * Who hears about a student's record: the guardians who may see it (not excluded, as the school
 * decided for students of age) and the student of age.
 */
export async function familyOf(
  tx: TenantTransaction,
  studentIds: readonly string[],
  on: string = todayInItaly(),
): Promise<string[]> {
  if (studentIds.length === 0) return [];
  const rows = await tx
    .select({ id: students.id, userId: students.userId, birthDate: students.birthDate })
    .from(students)
    .where(inArray(students.id, [...studentIds]));
  const result = new Set<string>();
  for (const r of rows) if (r.userId && isAdult(r.birthDate, on)) result.add(r.userId);
  const links = await tx
    .select({ userId: guardianships.userId, studentId: guardianships.studentId })
    .from(guardianships)
    .where(inArray(guardianships.studentId, [...studentIds]));
  for (const link of links)
    if (
      (await guardedStudents(tx, link.userId, [link.studentId], 'record', on)).has(link.studentId)
    )
      result.add(link.userId);
  return [...result];
}
