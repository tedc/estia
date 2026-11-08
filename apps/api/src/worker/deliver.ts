import {
  type Database,
  guardianships,
  notificationOutbox,
  schools as schools_,
  type TenantTransaction,
  withTenant,
} from '@registro/db';
import type { Id } from '@registro/domain';
import { and, asc, eq, isNull, lte, or, sql } from 'drizzle-orm';
import { clockInItaly, todayInItaly } from '../common/access';
import { guardianMayAct } from '../common/guardians';

/** A notification as a transport sends it: who, what kind, which act. Never the act's content. */
export interface OutgoingNotification {
  id: string;
  schoolId: string;
  userId: string;
  kind: string;
  channel: string;
  targetId: string;
  /** An invitation: the single-use link to choose the password, made at delivery. */
  link?: string;
}

/**
 * What a transport may answer instead of sending: the person has nowhere to receive it on this
 * channel (no browser subscribed to push). The row is `skipped` with the reason, not retried.
 */
export interface Undeliverable {
  skipped: string;
}

/** Sent (nothing to say), or `Undeliverable`. `void` keeps the transports that return nothing. */
// biome-ignore lint/suspicious/noConfusingVoidType: a transport that sends returns nothing.
export type SendOutcome = void | Undeliverable;

/** Where notifications go: email (NOT-2), push (NOT-3); a log in development. */
export interface NotificationTransport {
  send(notification: OutgoingNotification): Promise<SendOutcome>;
  /** One message with the day's notifications of a person on a channel (NOT-4). */
  sendDigest?(digest: {
    schoolId: string;
    userId: string;
    channel: string;
    items: OutgoingNotification[];
  }): Promise<SendOutcome>;
}

/** Attempts before a notification is `failed` for good. */
export const MAX_ATTEMPTS = 5;

export interface DeliveryReport {
  sent: number;
  skipped: number;
  failed: number;
  retried: number;
}

/**
 * Delivers the immediate notifications waiting in the outbox, school by school, inside
 * `withTenant()`; a reminder only once its `scheduled_for` has come. Rows are taken with `FOR UPDATE SKIP LOCKED`: two workers never take the same
 * one. Before sending, the recipient is checked again: a guardian excluded by a court (or of a
 * student of age, when the school says so) after the event gets nothing (`skipped`).
 */
export async function deliverPending(
  db: Database,
  transport: NotificationTransport,
  options: {
    batch?: number;
    onlySchools?: readonly string[];
    /** The instant reminders are due by (`scheduled_for`); now by default. */
    now?: Date;
    /** Makes the link of an invitation; without it invitations wait in the outbox. */
    invitations?: (userId: string) => Promise<string>;
  } = {},
): Promise<DeliveryReport> {
  const report: DeliveryReport = { sent: 0, skipped: 0, failed: 0, retried: 0 };
  const schools = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_pending_notifications() as id`,
    )
  ).rows
    .map((r) => r.id)
    // Tests run beside each other on one database: each limits the worker to its own school.
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of schools)
    await withTenant(db, schoolId as Id<'school'>, async (tx) => {
      const rows = await tx
        .select()
        .from(notificationOutbox)
        .where(
          and(
            eq(notificationOutbox.status, 'pending'),
            eq(notificationOutbox.mode, 'immediate'),
            // A reminder waits for its moment (MEE-3).
            or(
              isNull(notificationOutbox.scheduledFor),
              lte(notificationOutbox.scheduledFor, options.now ?? new Date()),
            ),
          ),
        )
        .orderBy(asc(notificationOutbox.createdAt))
        .limit(options.batch ?? 100)
        .for('update', { skipLocked: true });
      for (const row of rows) {
        if (!(await stillRecipient(tx, row))) {
          await mark(tx, row.id, { status: 'skipped', lastError: 'recipient_no_longer_allowed' });
          report.skipped++;
          continue;
        }
        if (row.kind === 'invitation' && !options.invitations) continue;
        try {
          const outcome = await transport.send({
            id: row.id,
            schoolId: row.schoolId,
            userId: row.userId,
            kind: row.kind,
            channel: row.channel,
            targetId: row.targetId,
            ...(row.kind === 'invitation' && options.invitations
              ? { link: await options.invitations(row.userId) }
              : {}),
          });
          if (outcome) {
            await mark(tx, row.id, {
              status: 'skipped',
              attempts: row.attempts + 1,
              lastError: outcome.skipped,
            });
            report.skipped++;
            continue;
          }
          await mark(tx, row.id, {
            status: 'sent',
            sentAt: new Date(),
            attempts: row.attempts + 1,
          });
          report.sent++;
        } catch (error) {
          const attempts = row.attempts + 1;
          const failed = attempts >= MAX_ATTEMPTS;
          // The error's class only: a transport's message can quote an address.
          await mark(tx, row.id, {
            status: failed ? 'failed' : 'pending',
            attempts,
            lastError: error instanceof Error ? error.constructor.name : 'error',
          });
          if (failed) report.failed++;
          else report.retried++;
        }
      }
    });
  return report;
}

/**
 * Sends the daily digests that are due: for each school, the rows in digest mode of a day already
 * past, or of today once the school's digest hour has come (`schools.digest_time`), in one message
 * per person and channel. Recipients are checked again, as for immediate ones.
 */
export async function deliverDigests(
  db: Database,
  transport: NotificationTransport,
  options: { now?: Date; onlySchools?: readonly string[] } = {},
): Promise<{ digests: number; items: number; skipped: number; failed: number }> {
  const now = options.now ?? new Date();
  const today = todayInItaly(now);
  const clock = clockInItaly(now);
  const report = { digests: 0, items: 0, skipped: 0, failed: 0 };
  const schools = (
    await db.execute<{ id: string }>(
      sql`select registro_schools_with_digests(${today}::date) as id`,
    )
  ).rows
    .map((r) => r.id)
    .filter((id) => !options.onlySchools || options.onlySchools.includes(id));
  for (const schoolId of schools)
    await withTenant(db, schoolId as Id<'school'>, async (tx) => {
      const [school] = await tx.select({ digestTime: schools_.digestTime }).from(schools_);
      const due = (day: string) =>
        day < today || (day === today && clock >= (school?.digestTime ?? '18:00'));
      const rows = (
        await tx
          .select()
          .from(notificationOutbox)
          .where(
            and(
              eq(notificationOutbox.status, 'pending'),
              eq(notificationOutbox.mode, 'digest'),
              lte(notificationOutbox.digestOn, today),
            ),
          )
          .orderBy(asc(notificationOutbox.createdAt))
          .for('update', { skipLocked: true })
      ).filter((r) => r.digestOn !== null && due(r.digestOn));
      const groups = new Map<string, typeof rows>();
      for (const row of rows) {
        if (!(await stillRecipient(tx, row))) {
          await mark(tx, row.id, { status: 'skipped', lastError: 'recipient_no_longer_allowed' });
          report.skipped++;
          continue;
        }
        const key = `${row.userId}|${row.channel}`;
        groups.set(key, [...(groups.get(key) ?? []), row]);
      }
      for (const group of groups.values()) {
        const [first] = group;
        if (!first || !transport.sendDigest) continue;
        let outcome: SendOutcome;
        try {
          outcome = await transport.sendDigest({
            schoolId,
            userId: first.userId,
            channel: first.channel,
            items: group.map((r) => ({
              id: r.id,
              schoolId: r.schoolId,
              userId: r.userId,
              kind: r.kind,
              channel: r.channel,
              targetId: r.targetId,
            })),
          });
        } catch (error) {
          // Like an immediate one: retried at the next round, `failed` after MAX_ATTEMPTS.
          for (const r of group) {
            const attempts = r.attempts + 1;
            await mark(tx, r.id, {
              status: attempts >= MAX_ATTEMPTS ? 'failed' : 'pending',
              attempts,
              lastError: error instanceof Error ? error.constructor.name : 'error',
            });
          }
          report.failed++;
          continue;
        }
        if (outcome) {
          for (const r of group)
            await mark(tx, r.id, {
              status: 'skipped',
              attempts: r.attempts + 1,
              lastError: outcome.skipped,
            });
          report.skipped += group.length;
          continue;
        }
        for (const r of group)
          await mark(tx, r.id, { status: 'sent', sentAt: now, attempts: r.attempts + 1 });
        report.digests++;
        report.items += group.length;
      }
    });
  return report;
}

function mark(
  tx: TenantTransaction,
  id: string,
  set: Partial<typeof notificationOutbox.$inferInsert>,
) {
  return tx.update(notificationOutbox).set(set).where(eq(notificationOutbox.id, id));
}

/** Whether the person may still receive a notification about this student today. */
async function stillRecipient(
  tx: TenantTransaction,
  row: typeof notificationOutbox.$inferSelect,
): Promise<boolean> {
  if (!row.studentId) return true;
  const [guardian] = await tx
    .select({ id: guardianships.id })
    .from(guardianships)
    .where(and(eq(guardianships.studentId, row.studentId), eq(guardianships.userId, row.userId)))
    .limit(1);
  // Not a guardian of the student (the student themselves, a teacher): the event decided it.
  if (!guardian) return true;
  const area = row.kind === 'communication' ? 'communications' : 'record';
  return guardianMayAct(tx, row.userId, row.studentId, area, todayInItaly());
}

/** Development: writes one line per notification, ids only. */
export class LogTransport implements NotificationTransport {
  constructor(
    private readonly write: (line: string) => void = (l) => process.stdout.write(`${l}\n`),
  ) {}

  async send(n: OutgoingNotification): Promise<void> {
    this.write(JSON.stringify({ msg: 'notification', id: n.id, kind: n.kind, channel: n.channel }));
  }

  async sendDigest(d: { channel: string; items: OutgoingNotification[] }): Promise<void> {
    this.write(JSON.stringify({ msg: 'digest', channel: d.channel, items: d.items.length }));
  }
}
