import { join } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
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
    await migrate(drizzle(pool), { migrationsFolder: join(__dirname, '../drizzle') });
  } finally {
    await pool.end();
  }
}
