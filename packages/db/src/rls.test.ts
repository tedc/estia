import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type TestDatabases,
} from '../test/database';
import { auditLog, schools } from './schema';
import { withTenant } from './tenant';

const SCHOOL_A = newId('school');
const SCHOOL_B = newId('school');

// Needs `docker compose up -d`. Without the variables the suite is skipped, loudly.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: schools and audit', () => {
  let dbs: TestDatabases;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    await dbs.owner.insert(schools).values([
      { id: SCHOOL_A, name: 'Istituto A', ministryCode: `TEST${SCHOOL_A.slice(-8)}` },
      { id: SCHOOL_B, name: 'Istituto B', ministryCode: `TEST${SCHOOL_B.slice(-8)}` },
    ]);
    await dbs.owner.insert(auditLog).values([
      { id: newId('audit'), schoolId: SCHOOL_A, actorKind: 'system', action: 'seed' },
      { id: newId('audit'), schoolId: SCHOOL_B, actorKind: 'system', action: 'seed' },
    ]);
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('shows only the current school', async () => {
    const rows = await withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.select().from(auditLog));
    expect(rows.map((r) => r.schoolId)).toEqual([SCHOOL_A]);
    const visibleSchools = await withTenant(dbs.app.db, SCHOOL_A, (tx) =>
      tx.select().from(schools),
    );
    expect(visibleSchools.map((s) => s.id)).toEqual([SCHOOL_A]);
  });

  it('shows nothing outside withTenant', async () => {
    expect(await dbs.app.db.select().from(auditLog)).toEqual([]);
  });

  it("refuses writing another school's rows", async () => {
    const reason = await databaseErrorOf(
      withTenant(dbs.app.db, SCHOOL_A, (tx) =>
        tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId: SCHOOL_B,
          actorKind: 'human',
          action: 'grade.create',
        }),
      ),
    );
    expect(reason).toMatch(/row-level security/);
  });

  it('keeps the audit log append-only', async () => {
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.update(auditLog).set({ action: 'tampered' })),
      ),
    ).toMatch(/permission denied/);
    expect(
      await databaseErrorOf(withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.delete(auditLog))),
    ).toMatch(/permission denied/);
  });
});
