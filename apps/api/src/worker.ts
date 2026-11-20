import { createDatabase, users } from '@registro/db';
import { eq } from 'drizzle-orm';
import { todayInItaly } from './common/access';
import { errorFields, JsonLogger } from './common/logger';
import { type AppConfig, loadConfig } from './config';
import { createStorage } from './storage/storage';
import { type ConvocationMailer, deliverConvocations } from './worker/convocations';
import {
  deliverDigests,
  deliverPending,
  LogTransport,
  type NotificationTransport,
} from './worker/deliver';
import { EmailTransport } from './worker/email';
import { invitationIssuer } from './worker/invitations';
import { deliverMadMails, eraseDueMad, madMailerOf, sweepOrphanMadCurricula } from './worker/mad';
import { sendPlanDeadlineReminders } from './worker/plan-reminders';
import { PushTransport, tenantPushStore } from './worker/push';
import { type SmtpOptions, sendMail } from './worker/smtp';
import { generateQueuedDrafts } from './worker/timetable-drafts';
import { HttpWebPushSender } from './worker/web-push';

/**
 * The worker: every few seconds it delivers what the outbox holds and generates the timetable
 * drafts waiting in the queue. Run beside the
 * API (`pnpm --filter @registro/api worker`), as many copies as needed: rows are locked, never
 * delivered twice. Transport: a log in development, email by SMTP with `NOTIFY_TRANSPORT=email`
 * (NOT-2), push by Web Push with the `VAPID_*` keys (NOT-3).
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL);
  const authDb = createDatabase(config.AUTH_DATABASE_URL);
  const invitations = invitationIssuer(config, authDb.db);
  const transport = transportOf(config, db.db, authDb.db);
  const mailer = convocationMailerOf(config);
  const madMailer = madMailerOf(config);
  const storage = createStorage(config);
  // The day of the last sweep of orphan curricula (SEC-12): once a day per worker.
  let sweptOn: string | null = null;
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
    } catch (error) {
      // A database hiccup: the rows stay pending, the next round tries again.
      log.write('error', 'worker_round_failed', errorFields(error));
    }
    try {
      // Reminders of the plan deadlines (PLAN-6): once a day, each deadline once. A school that
      // fails is logged and tried again the next day; the others go on.
      const today = todayInItaly();
      if (dailyDoneOn !== today) {
        const report = await sendPlanDeadlineReminders(db.db, {
          onError: (schoolId, error) =>
            log.write('error', 'plan_deadline_reminders_school_failed', {
              schoolId,
              ...errorFields(error),
            }),
        });
        log.write('info', 'plan_deadline_reminders', { ...report });
        dailyDoneOn = today;
      }
    } catch (error) {
      // The list of schools could not be read: the next round tries again.
      log.write('error', 'worker_plan_reminders_failed', errorFields(error));
    }
    try {
      // Convocations of substitutes (PERS-9): to aspirants without an account, by their address.
      await deliverConvocations(db.db, mailer);
    } catch (error) {
      log.write('error', 'worker_convocations_failed', errorFields(error));
    }
    try {
      // Messe a disposizione (PERS-10): e-mails to people without an account, then the erasure
      // of the offers past the school's keeping time or never confirmed.
      await deliverMadMails(db.db, madMailer, config.WEB_ORIGIN);
      const erasure = await eraseDueMad(db.db, storage);
      if (erasure.failed) log.write('error', 'mad_erase_storage_failed', { ...erasure });
      if (sweptOn !== todayInItaly()) {
        const sweep = await sweepOrphanMadCurricula(db.db, storage);
        log.write('info', 'mad_orphan_curricula', { ...sweep });
        sweptOn = todayInItaly();
      }
    } catch (error) {
      log.write('error', 'worker_mad_failed', errorFields(error));
    }
    await new Promise((resolve) => setTimeout(resolve, every));
  }
  await Promise.all([db.close(), authDb.close()]);
}

function smtpOf(config: AppConfig): SmtpOptions {
  return {
    host: config.SMTP_HOST as string,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    from: config.SMTP_FROM as string,
    ...(config.SMTP_USER ? { user: config.SMTP_USER, password: config.SMTP_PASSWORD ?? '' } : {}),
  };
}

/** By SMTP with `NOTIFY_TRANSPORT=email`; in development one line per message, no address. */
function convocationMailerOf(config: AppConfig): ConvocationMailer {
  if (config.NOTIFY_TRANSPORT === 'email') return (message) => sendMail(smtpOf(config), message);
  return async (message) => {
    process.stdout.write(`${JSON.stringify({ msg: 'convocation', subject: message.subject })}\n`);
  };
}

function transportOf(
  config: AppConfig,
  db: ReturnType<typeof createDatabase>['db'],
  authDb: ReturnType<typeof createDatabase>['db'],
): NotificationTransport {
  const log = new LogTransport();
  // Push by Web Push once the VAPID keys are set (NOT-3); otherwise to the log.
  const push =
    config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY && config.VAPID_SUBJECT
      ? new PushTransport(
          new HttpWebPushSender({
            publicKey: config.VAPID_PUBLIC_KEY,
            privateKey: config.VAPID_PRIVATE_KEY,
            subject: config.VAPID_SUBJECT,
          }),
          tenantPushStore(db),
          config.WEB_ORIGIN,
          config.PUSH_SERVICE_HOSTS,
          log,
        )
      : log;
  if (config.NOTIFY_TRANSPORT !== 'email') return push;
  // The address is read by the auth role, the only one that sees every user's e-mail.
  const addressOf = async (userId: string) =>
    (await authDb.select({ email: users.email }).from(users).where(eq(users.id, userId)))[0]
      ?.email ?? null;
  return new EmailTransport(smtpOf(config), addressOf, config.WEB_ORIGIN, push);
}

if (require.main === module) void main();
