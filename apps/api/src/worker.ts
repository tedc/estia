import { createDatabase } from '@registro/db';
import { loadConfig } from './config';
import { deliverDigests, deliverPending, LogTransport } from './worker/deliver';

/**
 * The notification worker: every few seconds it delivers what the outbox holds. Run beside the
 * API (`pnpm --filter @registro/api worker`), as many copies as needed: rows are locked, never
 * delivered twice. Transport: a log until email (NOT-2) and push (NOT-3) exist.
 */
async function main(): Promise<void> {
  const config = loadConfig();
  const db = createDatabase(config.DATABASE_URL);
  const transport = new LogTransport();
  const every = Number(process.env.WORKER_INTERVAL_MS ?? 5000);
  let stopping = false;
  process.on('SIGTERM', () => {
    stopping = true;
  });
  while (!stopping) {
    await deliverPending(db.db, transport);
    await deliverDigests(db.db, transport);
    await new Promise((resolve) => setTimeout(resolve, every));
  }
  await db.close();
}

if (require.main === module) void main();
