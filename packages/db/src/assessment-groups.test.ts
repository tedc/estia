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
import { assessments, schools, studyGroups } from './schema';
import { withTenant } from './tenant';

/** REG-6: the kinds that count in the limits, and assessments of a study group. */
describe.skipIf(!HAS_TEST_DATABASE)('assessment kinds and group assessments', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const groupOf = (school: SeededSchool) => ({
    id: newId('studyGroup'),
    schoolId: school.school.id,
    schoolYearId: school.year.id,
    kind: 'language' as const,
    name: 'Tedesco',
  });
  const assessmentOf = (studyGroupId: string) => ({
    id: newId('assessment'),
    schoolId: a.school.id,
    classGroupId: a.classGroup.id,
    subjectId: a.subject.id,
    teacherId: a.teacher.id,
    date: '2026-10-22',
    kind: 'written' as const,
    studyGroupId,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('counts every kind until the school chooses, and lets it choose', async () => {
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select({ kinds: schools.countedAssessmentKinds }).from(schools),
    );
    expect(row?.kinds).toEqual(['written', 'oral', 'practical', 'graphic']);
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ countedAssessmentKinds: ['written', 'practical'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it('ties a group assessment only to a group of its own school, and never edits it', async () => {
    const mine = groupOf(a);
    const theirs = groupOf(b);
    await dbs.owner.insert(studyGroups).values([mine, theirs]);
    const planned = assessmentOf(mine.id);
    expect(await run((tx) => tx.insert(assessments).values(planned))).toBe('no error');
    expect(await run((tx) => tx.insert(assessments).values(assessmentOf(theirs.id)))).toMatch(
      /assessments_study_group_fk/,
    );
    expect(
      await run((tx) =>
        tx.update(assessments).set({ studyGroupId: null }).where(eq(assessments.id, planned.id)),
      ),
    ).toMatch(/permission denied/);
  });
});
