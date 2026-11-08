import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { schools } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("the school's warning share of absences (CONF-2)", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const setShare = (share: string, school = () => a) =>
    run(
      (tx) =>
        tx
          .update(schools)
          .set({ attendanceWarningShare: share })
          .where(eq(schools.id, school().school.id)),
      school,
    );

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts at 80% of the allowed absences', async () => {
    const [school] = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(schools));
    expect(school?.attendanceWarningShare).toBe('0.80');
  });

  it('is changed by the app, between 0 (excluded) and 1', async () => {
    expect(await setShare('0.70')).toBe('no error');
    expect(await setShare('1.00')).toBe('no error');
    expect(await setShare('0.00')).toMatch(/schools_attendance_warning_share_check/);
    expect(await setShare('1.10')).toMatch(/schools_attendance_warning_share_check|overflow/);
  });

  it('stays with its own school', async () => {
    expect(await setShare('0.60', () => b)).toBe('no error');
    const [own] = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(schools));
    expect(own?.attendanceWarningShare).toBe('1.00');
  });
});
