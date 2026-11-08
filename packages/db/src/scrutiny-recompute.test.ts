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
import { periods, schools, scrutinies, scrutinyGrades } from './schema';
import { type TenantTransaction, withTenant } from './tenant';

/** SCR-1: the chair recalculates the averages of an open scrutinio; a closed one stays frozen. */
describe.skipIf(!HAS_TEST_DATABASE)('recalculating the proposals of a scrutinio', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const scrutinyId = newId('scrutiny');
  const run = (work: Parameters<typeof withTenant>[2], school: SeededSchool = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const recompute = (average: string) => (tx: TenantTransaction) =>
    tx
      .update(scrutinyGrades)
      .set({ average, proposedGrade: 7, recomputedAt: new Date() })
      .where(eq(scrutinyGrades.scrutinyId, scrutinyId));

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
      ordinal: 1,
      name: 'Primo quadrimestre',
      startsOn: '2026-09-14',
      endsOn: '2027-01-31',
    });
    await dbs.owner.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: a.school.id,
      periodId,
      classGroupId: a.classGroup.id,
      isFinal: false,
      openedBy: a.teacher.id,
    });
    await dbs.owner.insert(scrutinyGrades).values({
      schoolId: a.school.id,
      scrutinyId,
      studentId: a.student.id,
      subjectId: a.subject.id,
      average: '6.00',
      proposedGrade: 6,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps the teachers’ proposals until the school chooses otherwise', async () => {
    const [school] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ keeps: schools.scrutinyRecomputeKeepsEdited }).from(schools),
    );
    expect(school?.keeps).toBe(true);
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ scrutinyRecomputeKeepsEdited: false })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it('rewrites the average while open, never in another school, never once closed', async () => {
    expect(await run(recompute('7.00'))).toBe('no error');
    const [after] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(scrutinyGrades).where(eq(scrutinyGrades.scrutinyId, scrutinyId)),
    );
    expect(after).toMatchObject({ average: '7.00', proposedGrade: 7 });
    expect(after?.recomputedAt).toBeInstanceOf(Date);
    // Another school does not even see the row: nothing is updated.
    await run(recompute('9.00'), b);
    const [still] = await dbs.owner
      .select({ average: scrutinyGrades.average })
      .from(scrutinyGrades)
      .where(eq(scrutinyGrades.scrutinyId, scrutinyId));
    expect(still?.average).toBe('7.00');
    await dbs.owner
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: a.teacher.id })
      .where(eq(scrutinies.id, scrutinyId));
    expect(await run(recompute('8.00'))).toMatch(/scrutiny closed/);
  });
});
