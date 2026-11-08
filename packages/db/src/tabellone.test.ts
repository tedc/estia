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
import { periods, schools, scrutinies } from './schema';
import { withTenant } from './tenant';

/**
 * SCR-3: the tabellone published to the families. The publication is a fact on `scrutinies`
 * (who and when), only after closing and only once; the school's choices are on `schools`.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the tabellone published to the families', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const scrutinyId = newId('scrutiny');
  const run = (work: Parameters<typeof withTenant>[2], school: SeededSchool = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const publish = (at = new Date()) =>
    run((tx) =>
      tx
        .update(scrutinies)
        .set({ publishedAt: at, publishedBy: a.teacher.id })
        .where(eq(scrutinies.id, scrutinyId)),
    );

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const periodId = newId('period');
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'semester',
      ordinal: 2,
      name: 'Secondo quadrimestre',
      startsOn: '2027-02-01',
      endsOn: '2027-06-10',
    });
    await dbs.owner.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: a.school.id,
      periodId,
      classGroupId: a.classGroup.id,
      isFinal: true,
      openedBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('is published after closing, once, never by another school', async () => {
    expect(await publish()).toMatch(/scrutinies_published_check/);
    await dbs.owner
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: a.teacher.id })
      .where(eq(scrutinies.id, scrutinyId));
    // From another school the row is not visible: nothing changes.
    await run(
      (tx) =>
        tx
          .update(scrutinies)
          .set({ publishedAt: new Date(), publishedBy: b.teacher.id })
          .where(eq(scrutinies.id, scrutinyId)),
      b,
    );
    const [untouched] = await dbs.owner
      .select({ publishedAt: scrutinies.publishedAt })
      .from(scrutinies)
      .where(eq(scrutinies.id, scrutinyId));
    expect(untouched?.publishedAt).toBeNull();
    expect(await publish()).toBe('no error');
    expect(await publish()).toMatch(/tabellone already published/);
  });

  it('keeps the choices of the school, shown and no limit at first', async () => {
    const read = () =>
      withTenant(dbs.app.db, a.school.id, (tx) =>
        tx
          .select({
            suspension: schools.tabelloneSuspension,
            visibleDays: schools.tabelloneVisibleDays,
          })
          .from(schools),
      );
    expect(await read()).toEqual([{ suspension: 'shown', visibleDays: null }]);
    const write = (suspension: string, visibleDays: number | null) =>
      run((tx) =>
        tx
          .update(schools)
          .set({ tabelloneSuspension: suspension, tabelloneVisibleDays: visibleDays })
          .where(eq(schools.id, a.school.id)),
      );
    expect(await write('hidden', null)).toMatch(/schools_tabellone_check/);
    expect(await write('pending', 0)).toMatch(/schools_tabellone_check/);
    expect(await write('pending', 15)).toBe('no error');
    expect(await read()).toEqual([{ suspension: 'pending', visibleDays: 15 }]);
  });
});
