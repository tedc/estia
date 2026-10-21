import {
  type Database,
  guardianships,
  notificationOutbox,
  type TenantTransaction,
  withTenant,
} from '@registro/db';
import type { Id } from '@registro/domain';
import { and, asc, eq, sql } from 'drizzle-orm';
import { todayInItaly } from '../common/access';
import { guardianMayAct } from '../common/guardians';

/** A notification as a transport sends it: who, what kind, which act. Never the act's content. */
export interface OutgoingNotification {
  id: string;
  schoolId: string;
  userId: string;
  kind: string;
  channel: string;
  targetId: string;
}

/** Where notifications go: email (NOT-2), push (NOT-3); a log in development. */
export interface NotificationTransport {
  send(notification: OutgoingNotification): Promise<void>;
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
 * `withTenant()`. Rows are taken with `FOR UPDATE SKIP LOCKED`: two workers never take the same
 * one. Before sending, the recipient is checked again: a guardian excluded by a court (or of a
 * student of age, when the school says so) after the event gets nothing (`skipped`).
 */
export async function deliverPending(
  db: Database,
  transport: NotificationTransport,
  options: { batch?: number; onlySchools?: readonly string[] } = {},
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
          and(eq(notificationOutbox.status, 'pending'), eq(notificationOutbox.mode, 'immediate')),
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
        try {
          await transport.send({
            id: row.id,
            schoolId: row.schoolId,
            userId: row.userId,
            kind: row.kind,
            channel: row.channel,
            targetId: row.targetId,
          });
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
}
