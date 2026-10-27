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
import { staffAssignments } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('staff assignments of the organigram', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const assignment = () => ({
    id: newId('staffAssignment'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    userId: a.teacher.id,
    kind: 'strategic_function' as const,
    title: 'Area 2 – Inclusione',
    startsOn: '2026-09-01',
    recordedBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants a title and the dates in order', async () => {
    expect(
      await run((tx) => tx.insert(staffAssignments).values({ ...assignment(), title: '  ' })),
    ).toMatch(/staff_assignments_title_check/);
    expect(
      await run((tx) =>
        tx.insert(staffAssignments).values({ ...assignment(), endsOn: '2026-08-31' }),
      ),
    ).toMatch(/staff_assignments_dates_check/);
  });

  it('is cancelled once, never edited nor deleted, and stays inside the school', async () => {
    const row = assignment();
    expect(await run((tx) => tx.insert(staffAssignments).values(row))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(staffAssignments).set({ title: 'Altro' }).where(eq(staffAssignments.id, row.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(staffAssignments).where(eq(staffAssignments.id, row.id))),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(staffAssignments)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Errore',
          })
          .where(eq(staffAssignments.id, row.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffAssignments)),
    ).toEqual([]);
    // Another school's year or class cannot be named.
    expect(
      await run((tx) =>
        tx.insert(staffAssignments).values({ ...assignment(), schoolYearId: b.year.id }),
      ),
    ).toMatch(/staff_assignments_school_year_fk/);
    expect(
      await run((tx) =>
        tx.insert(staffAssignments).values({ ...assignment(), classGroupId: b.classGroup.id }),
      ),
    ).toMatch(/staff_assignments_class_group_fk/);
    expect(
      await run(
        (tx) => tx.insert(staffAssignments).values(assignment()),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });
});
