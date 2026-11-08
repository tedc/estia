import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { periods, schools, scrutinies, scrutinyStudents } from './schema';
import { withTenant } from './tenant';

/**
 * SCR-2: the judgements of religion and of the alternative activity, two columns of
 * `scrutiny_students` frozen with the scrutinio, and the school's scale, a column of `schools`.
 */
describe.skipIf(!HAS_TEST_DATABASE)('judgements of religion in the scrutinio', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const scrutinyId = newId('scrutiny');
  const run = (work: Parameters<typeof withTenant>[2], school: SeededSchool = a) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const row = () =>
    and(eq(scrutinyStudents.scrutinyId, scrutinyId), eq(scrutinyStudents.studentId, a.student.id));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const periodId = newId('period');
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'other',
      ordinal: 1,
      name: 'Anno',
      startsOn: '2026-09-14',
      endsOn: '2027-06-10',
    });
    await dbs.owner.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: a.school.id,
      periodId,
      classGroupId: a.classGroup.id,
      isFinal: false,
      openedBy: a.teacher.id,
    });
    await dbs.owner
      .insert(scrutinyStudents)
      .values({ schoolId: a.school.id, scrutinyId, studentId: a.student.id });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('starts with the register’s scale and is changed by the school only', async () => {
    const [before] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ scale: schools.religionJudgementScale }).from(schools),
    );
    expect(before?.scale).toBeNull();
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ religionJudgementScale: ['non sufficiente', 'sufficiente', 'buono'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ religionJudgementScale: ['solo'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_religion_judgement_scale_check/);
    // From another school the row of A is not visible: nothing changes.
    await run(
      (tx) =>
        tx
          .update(schools)
          .set({ religionJudgementScale: ['x', 'y'] })
          .where(eq(schools.id, a.school.id)),
      b,
    );
    const [after] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ scale: schools.religionJudgementScale }).from(schools),
    );
    expect(after?.scale).toEqual(['non sufficiente', 'sufficiente', 'buono']);
  });

  it('is written with its kind while the scrutinio is open, then frozen', async () => {
    expect(
      await run((tx) =>
        tx.update(scrutinyStudents).set({ religionJudgement: 'buono' }).where(row()),
      ),
    ).toMatch(/scrutiny_students_religion_check/);
    expect(
      await run((tx) =>
        tx
          .update(scrutinyStudents)
          .set({ religionKind: 'leave_school', religionJudgement: 'buono' })
          .where(row()),
      ),
    ).toMatch(/scrutiny_students_religion_check/);
    expect(
      await run((tx) =>
        tx
          .update(scrutinyStudents)
          .set({ religionKind: 'catholic_religion', religionJudgement: 'buono' })
          .where(row()),
      ),
    ).toBe('no error');
    await dbs.owner
      .update(scrutinies)
      .set({ closedAt: new Date(), closedBy: a.teacher.id })
      .where(eq(scrutinies.id, scrutinyId));
    expect(
      await run((tx) =>
        tx.update(scrutinyStudents).set({ religionJudgement: 'ottimo' }).where(row()),
      ),
    ).toMatch(/scrutiny closed/);
  });
});
