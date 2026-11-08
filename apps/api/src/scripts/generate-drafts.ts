// Generates the queued timetable drafts of one school once, like a round of the worker (ORA-4):
// for the web end-to-end tests, which have no worker running. Refuses any non-local database.
// Usage: pnpm --filter @registro/api drafts:once <schoolId>
import { assertLocalDatabase, createDatabase } from '@registro/db';
import { generateQueuedDrafts } from '../worker/timetable-drafts';

async function main(): Promise<void> {
  const schoolId = process.argv[2];
  const url = process.env.DATABASE_URL;
  if (!schoolId || !url) throw new Error('Usage: drafts:once <schoolId>, with DATABASE_URL set.');
  assertLocalDatabase(url);
  const app = createDatabase(url);
  try {
    const report = await generateQueuedDrafts(app.db, { onlySchools: [schoolId] });
    console.log(`Bozze: ${report.done} generate, ${report.failed} fallite`);
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
