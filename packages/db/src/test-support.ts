import { Pool } from 'pg';
import { runMigrations } from './migrator';
import { assertTestDatabase } from './test-guard';

/**
 * Drops and rebuilds the test database from the migrations, so a test run never depends on what
 * an earlier run left behind. Refuses anything that is not a local test database.
 */
export async function rebuildTestDatabase(ownerUrl: string): Promise<void> {
  assertTestDatabase(ownerUrl);
  const pool = new Pool({ connectionString: ownerUrl });
  try {
    await pool.query('drop schema if exists drizzle cascade');
    await pool.query('drop schema public cascade');
    await pool.query('create schema public');
    await runMigrations(pool);
  } finally {
    await pool.end();
  }
}
