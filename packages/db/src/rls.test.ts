import { newId } from '@registro/domain';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type DatabaseHandle } from './client';
import { auditLog, schools } from './schema';
import { withTenant } from './tenant';
import { assertTestDatabase } from './test-guard';

const APP_URL = process.env.TEST_DATABASE_URL;
const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;

const SCHOOL_A = newId('school');
const SCHOOL_B = newId('school');

// Needs `docker compose up -d`. Without the variables the suite is skipped, loudly.
describe.skipIf(!APP_URL || !OWNER_URL)('row-level security', () => {
  let owner: Pool;
  let app: DatabaseHandle;

  beforeAll(async () => {
    assertTestDatabase(APP_URL as string);
    assertTestDatabase(OWNER_URL as string);
    owner = new Pool({ connectionString: OWNER_URL });
    const ownerDb = drizzle(owner);
    await migrate(ownerDb, { migrationsFolder: `${__dirname}/../drizzle` });
    await ownerDb.execute(sql`truncate audit_log, schools`);
    await ownerDb.insert(schools).values([
      { id: SCHOOL_A, name: 'IPSEOA Buontalenti', ministryCode: 'TEST00001A' },
      { id: SCHOOL_B, name: 'Liceo di prova', ministryCode: 'TEST00002B' },
    ]);
    await ownerDb.insert(auditLog).values([
      { id: newId('user'), schoolId: SCHOOL_A, actorKind: 'system', action: 'seed' },
      { id: newId('user'), schoolId: SCHOOL_B, actorKind: 'system', action: 'seed' },
    ]);
    app = createDatabase(APP_URL as string);
  });

  afterAll(async () => {
    await app?.close();
    await owner?.end();
  });

  it('shows only the current school', async () => {
    const rows = await withTenant(app.db, SCHOOL_A, (tx) => tx.select().from(auditLog));
    expect(rows.map((r) => r.schoolId)).toEqual([SCHOOL_A]);
    const visibleSchools = await withTenant(app.db, SCHOOL_A, (tx) => tx.select().from(schools));
    expect(visibleSchools.map((s) => s.id)).toEqual([SCHOOL_A]);
  });

  it('shows nothing outside withTenant', async () => {
    expect(await app.db.select().from(auditLog)).toEqual([]);
  });

  it("refuses writing another school's rows", async () => {
    await expectDatabaseError(
      withTenant(app.db, SCHOOL_A, (tx) =>
        tx.insert(auditLog).values({
          id: newId('user'),
          schoolId: SCHOOL_B,
          actorKind: 'human',
          action: 'grade.create',
        }),
      ),
      /row-level security/,
    );
  });

  it('keeps the audit log append-only', async () => {
    await expectDatabaseError(
      withTenant(app.db, SCHOOL_A, (tx) => tx.update(auditLog).set({ action: 'tampered' })),
      /permission denied/,
    );
    await expectDatabaseError(
      withTenant(app.db, SCHOOL_A, (tx) => tx.delete(auditLog)),
      /permission denied/,
    );
  });
});

// Drizzle wraps the driver error: the Postgres reason is in `cause`.
async function expectDatabaseError(work: Promise<unknown>, reason: RegExp): Promise<void> {
  const error = await work.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(Error);
  const cause = (error as Error).cause;
  expect(cause instanceof Error ? cause.message : String(error)).toMatch(reason);
}
