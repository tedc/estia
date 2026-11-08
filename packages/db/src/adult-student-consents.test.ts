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
import { adultStudentConsents, schools } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('the choices of students of age about their guardians', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const consent = (school: SeededSchool, studentId = school.student.id) => ({
    id: newId('adultStudentConsent'),
    schoolId: school.school.id,
    studentId,
    record: false,
    communications: true,
    decidedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's choices to itself, never changed nor deleted", async () => {
    const c = consent(a);
    expect(await run((tx) => tx.insert(adultStudentConsents).values(c))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(adultStudentConsents)
          .set({ record: true })
          .where(eq(adultStudentConsents.id, c.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(adultStudentConsents).where(eq(adultStudentConsents.id, c.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(adultStudentConsents),
    );
    expect(seen).toEqual([]);
  });

  it('lets a choice point only at a student of its own school', async () => {
    expect(
      await run((tx) => tx.insert(adultStudentConsents).values(consent(a, b.student.id))),
    ).toMatch(/adult_student_consents_student_fk/);
    expect(
      await run(
        (tx) => tx.insert(adultStudentConsents).values(consent(a)),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });

  it('lets the school decide whether students of age choose', async () => {
    expect(
      await run((tx) =>
        tx.update(schools).set({ adultStudentsChoose: false }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
