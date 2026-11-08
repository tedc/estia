import { createDatabase, users } from '@registro/db';
import { eq } from 'drizzle-orm';
import { todayInItaly } from './common/access';
import { errorFields, JsonLogger } from './common/logger';
import { type AppConfig, loadConfig } from './config';
import {
  deliverDigests,
  deliverPending,
  LogTransport,
  type NotificationTransport,
} from './worker/deliver';
import { EmailTransport } from './worker/email';
import { invitationIssuer } from './worker/invitations';
import { sendPlanDeadlineReminders } from './worker/plan-reminders';
import { generateQueuedDrafts } from './worker/timetable-drafts';

/**
 * The worker: every few seconds it delivers what the outbox holds and generates the timetable
 * drafts waiting in the queue. Run beside the
 * API (`pnpm --filter @registro/api worker`), as many copies as needed: rows are locked, never
 * delivered twice. Transport: a log in development, email by SMTP with `NOTIFY_TRANSPORT=email`
 * (NOT-2); push is still to come (NOT-3).
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL);
  const authDb = createDatabase(config.AUTH_DATABASE_URL);
  const invitations = invitationIssuer(config, authDb.db);
  const transport = transportOf(config, authDb.db);
  const log = new JsonLogger(config.LOG_LEVEL);
  const every = Number(process.env.WORKER_INTERVAL_MS ?? 5000);
  // The day of the last round of the daily jobs (Italian date): they run once a day per worker,
  // and are idempotent when several workers run.
  let dailyDoneOn: string | null = null;
  let stopping = false;
  process.on('SIGTERM', () => {
    stopping = true;
  });
  while (!stopping) {
    try {
      await deliverPending(db.db, transport, { invitations });
      await deliverDigests(db.db, transport);
      // Timetable drafts (ORA-3): seconds of work each, a few per round.
      await generateQueuedDrafts(db.db);
      // Reminders of the plan deadlines (PLAN-6): once a day, each deadline once.
      const today = todayInItaly();
      if (dailyDoneOn !== today) {
        const report = await sendPlanDeadlineReminders(db.db);
        log.write('info', 'plan_deadline_reminders', { ...report });
        dailyDoneOn = today;
      }
    } catch (error) {
      // A database hiccup: the rows stay pending, the next round tries again.
      log.write('error', 'worker_round_failed', errorFields(error));
    }
    await new Promise((resolve) => setTimeout(resolve, every));
  }
  await Promise.all([db.close(), authDb.close()]);
}

function transportOf(
  config: AppConfig,
  authDb: ReturnType<typeof createDatabase>['db'],
): NotificationTransport {
  const log = new LogTransport();
  if (config.NOTIFY_TRANSPORT !== 'email') return log;
  // The address is read by the auth role, the only one that sees every user's e-mail.
  const addressOf = async (userId: string) =>
    (await authDb.select({ email: users.email }).from(users).where(eq(users.id, userId)))[0]
      ?.email ?? null;
  return new EmailTransport(
    {
      host: config.SMTP_HOST as string,
      port: config.SMTP_PORT,
      secure: config.SMTP_SECURE,
      from: config.SMTP_FROM as string,
      ...(config.SMTP_USER ? { user: config.SMTP_USER, password: config.SMTP_PASSWORD ?? '' } : {}),
    },
    addressOf,
    config.WEB_ORIGIN,
    log,
  );
}

if (require.main === module) void main();
