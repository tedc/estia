import { Pool } from 'pg';
import { describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, OWNER_URL } from '../test/database';
import { runMigrations } from './migrator';
import { assertTestDatabase } from './test-guard';

// A database that already exists, upgraded across migrations that add enum values (0049, 0071, …)
// and later ones that use them: the case drizzle's single transaction failed with 55P04.
describe.skipIf(!HAS_TEST_DATABASE)('runMigrations on an existing database', () => {
  it('upgrades a schema built up to an older migration', async () => {
    const ownerUrl = OWNER_URL as string;
    assertTestDatabase(ownerUrl);
    const upgradeUrl = new URL(ownerUrl);
    // Named after the test database, so runs in parallel (one test database each) never drop
    // each other's upgrade database.
    const name = `${upgradeUrl.pathname.slice(1)}_upgrade`;
    if (!/^[a-z0-9_]+$/.test(name)) throw new Error(`unexpected test database name: ${name}`);
    upgradeUrl.pathname = `/${name}`;
    assertTestDatabase(upgradeUrl.toString());

    const admin = new Pool({ connectionString: ownerUrl });
    await admin.query(`drop database if exists ${name} with (force)`);
    await admin.query(`create database ${name}`);
    const pool = new Pool({ connectionString: upgradeUrl.toString() });
    try {
      expect(await runMigrations(pool, { upTo: '0037_plan_measures' })).toBe(38);
      expect(await runMigrations(pool)).toBeGreaterThan(0);
      expect(await runMigrations(pool)).toBe(0);
      const roles = await pool.query<{ value: string }>(
        'select unnest(enum_range(null::role))::text as value',
      );
      expect(roles.rows.map((row) => row.value)).toContain('dsga');
    } finally {
      await pool.end();
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    }
  }, 120_000);
});
