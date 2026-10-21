import {
  guardianships,
  notificationOutbox,
  notificationPreferences,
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
  newId,
} from '@registro/domain';
import { inArray } from 'drizzle-orm';
import { clockInItaly, todayInItaly } from './access';
import { guardedStudents } from './guardians';

export interface NotificationEvent {
  kind: NotificationKind;
  /** The act it is about. */
  targetId: string;
  studentId?: string | null;
  userIds: readonly string[];
}

/**
 * Queues a notification for some people, in the caller's transaction: one outbox row per person
 * and channel, as their preferences say (off, now, or in the daily digest). Never the author.
 */
export async function notify(
  tx: TenantTransaction,
  authorId: string,
  schoolId: string,
  event: NotificationEvent,
): Promise<number> {
  const userIds = [...new Set(event.userIds)].filter((u) => u !== authorId);
  if (userIds.length === 0) return 0;
  const preferences = await tx
    .select()
    .from(notificationPreferences)
    .where(inArray(notificationPreferences.userId, userIds));
  const [school] = await tx.select({ digestTime: schools.digestTime }).from(schools);
  const now = new Date();
  const digestOn = digestDate(todayInItaly(now), clockInItaly(now), school?.digestTime ?? '18:00');
  const rows = userIds.flatMap((userId) =>
    NOTIFICATION_CHANNELS.flatMap((channel) => {
      const mode = effectiveMode(
        preferences.filter((p) => p.userId === userId),
        event.kind,
        channel,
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
