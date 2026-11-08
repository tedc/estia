import { newId } from '@registro/domain';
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
import { compensationFunds, compensationLines, schools } from './schema';
import { withTenant } from './tenant';

/** COMP-4: what a line pays from the register, and the school's rounding of proposed reports. */
describe.skipIf(!HAS_TEST_DATABASE)('the sources and the rounding of proposed reports', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const lineId = newId('compensationLine');
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const fundId = newId('compensationFund');
    await dbs.owner.insert(compensationFunds).values({
      id: fundId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'school_fund',
      title: 'FIS',
      amountCents: 100_000,
      recordedBy: a.teacher.id,
    });
    await dbs.owner.insert(compensationLines).values({
      id: lineId,
      schoolId: a.school.id,
      fundId,
      title: 'Corsi di recupero',
      basis: 'lump_sum',
      amountCents: 10_000,
      recordedBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts a line with no source, changed in place with known sources only', async () => {
    const [line] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(compensationLines).where(eq(compensationLines.id, lineId)),
    );
    expect(line?.reportSources).toEqual([]);
    const set = (reportSources: string[]) =>
      run((tx) =>
        tx.update(compensationLines).set({ reportSources }).where(eq(compensationLines.id, lineId)),
      );
    expect(await set(['recovery_course', 'cover_extra_hours'])).toBe('no error');
    expect(await set(['lessons'])).toMatch(/compensation_lines_report_sources_check/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(compensationLines),
    );
    expect(seen).toEqual([]);
  });

  it('lets the school choose its rounding, among the known ones', async () => {
    const set = (reportHourRounding: string) =>
      run((tx) =>
        tx.update(schools).set({ reportHourRounding }).where(eq(schools.id, a.school.id)),
      );
    expect(await set('nearest')).toBe('no error');
    expect(await set('half')).toMatch(/schools_report_hour_rounding_check/);
  });
});
