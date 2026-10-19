import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { assertTestDatabase } from '../src/test-guard';

/**
 * Rebuilds the test database from the migrations before every run, so results never depend on
 * what an earlier run left behind. The guard makes this impossible on a real database.
 */
export default async function setup(): Promise<void> {
  const appUrl = process.env.TEST_DATABASE_URL;
  const ownerUrl = process.env.TEST_MIGRATION_DATABASE_URL;
  if (!appUrl || !ownerUrl) return;
  assertTestDatabase(appUrl);
  assertTestDatabase(ownerUrl);
  const pool = new Pool({ connectionString: ownerUrl });
  try {
    await pool.query('drop schema if exists drizzle cascade');
    await pool.query('drop schema public cascade');
    await pool.query('create schema public');
    await migrate(drizzle(pool), { migrationsFolder: join(__dirname, '../drizzle') });
  } finally {
    await pool.end();
  }
}
