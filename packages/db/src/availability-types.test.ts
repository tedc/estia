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
import { availabilityTypes, schools, staffAvailability } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("the school's own types of hour at disposal", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const type = (school: SeededSchool, name = 'Potenziamento') => ({
    id: newId('availabilityType'),
    schoolId: school.school.id,
    name,
    position: 0,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's types to itself, renamed and archived but never deleted", async () => {
    const t = type(a);
    expect(await run((tx) => tx.insert(availabilityTypes).values(t))).toBe('no error');
    expect(await run((tx) => tx.insert(availabilityTypes).values(type(a, '')))).toMatch(
      /availability_types_name_check/,
    );
    expect(
      await run((tx) =>
        tx
          .update(availabilityTypes)
          .set({ name: 'Ora di potenziamento', position: 2, archivedAt: new Date() })
          .where(eq(availabilityTypes.id, t.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(availabilityTypes).where(eq(availabilityTypes.id, t.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(availabilityTypes),
    );
    expect(seen).toEqual([]);
  });

  it('lets an hour at disposal point only at a type of its own school', async () => {
    const other = type(b);
    expect(
      await run(
        (tx) => tx.insert(availabilityTypes).values(other),
        () => b,
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(staffAvailability).values({
          id: newId('staffAvailability'),
          schoolId: a.school.id,
          teacherId: a.teacher.id,
          weekday: 1,
          slot: 2,
          validFrom: '2026-09-01',
          typeId: other.id,
          recordedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/staff_availability_type_fk/);
  });

  it('lets the school change its order of cover criteria', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ coverCriteria: ['owes_hours', 'teaches_class'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
