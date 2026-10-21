import { Pool } from 'pg';
import { runMigrations } from './migrator';

// Runs as the schema owner (MIGRATION_DATABASE_URL), never as the application role.
async function main(): Promise<void> {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('MIGRATION_DATABASE_URL is not set.');
  const pool = new Pool({ connectionString: url });
  try {
    const applied = await runMigrations(pool);
    process.stdout.write(`Applied ${applied} migration(s).\n`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  const cause =
    error instanceof Error && error.cause instanceof Error ? `: ${error.cause.message}` : '';
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}${cause}\n`);
  process.exit(1);
});
