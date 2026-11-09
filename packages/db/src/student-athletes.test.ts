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
import { schools, studentAthletes, studentPlans } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('student-athletes and the PFP (PLAN-8)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const athlete = (school: SeededSchool) => ({
    id: newId('studentAthlete'),
    schoolId: school.school.id,
    studentId: school.student.id,
    schoolYearId: school.year.id,
    discipline: 'Nuoto',
    level: 'Atleta di interesse nazionale',
    schoolTutorId: school.teacher.id,
    sportTutorName: 'Marco Allenatore',
    sportClub: 'Società Nuoto Esempio',
    recordedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one recognition at a time, annulled with a reason and never changed or deleted', async () => {
    const row = athlete(a);
    expect(await run((tx) => tx.insert(studentAthletes).values(row))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(studentAthletes).values({ ...athlete(a), id: newId('studentAthlete') }),
      ),
    ).toMatch(/student_athletes_current_unique/);
    expect(
      await run((tx) =>
        tx.update(studentAthletes).set({ level: 'Altro' }).where(eq(studentAthletes.id, row.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(studentAthletes).where(eq(studentAthletes.id, row.id))),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(studentAthletes)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(studentAthletes.id, row.id)),
      ),
    ).toBe('no error');
  });

  it('refuses empty names of the tutors', async () => {
    expect(
      await run((tx) => tx.insert(studentAthletes).values({ ...athlete(a), sportTutorName: '' })),
    ).toMatch(/student_athletes_text_check/);
  });

  it('stores a PFP as a plan of the student', async () => {
    expect(
      await run((tx) =>
        tx.insert(studentPlans).values({
          id: newId('studentPlan'),
          schoolId: a.school.id,
          studentId: a.student.id,
          schoolYearId: a.year.id,
          kind: 'pfp',
          version: 1,
          sections: { frequenza_assenze: { text: 'Bozza' } },
          authorId: a.teacher.id,
        }),
      ),
    ).toBe('no error');
  });

  it('lets the school change its student-athlete options', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            sportLevels: ['Serie A'],
            sportMotiveRequiresAthlete: false,
            derogationMotives: ['sport_competition', 'sport_training'],
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it('keeps another school out', async () => {
    expect(
      await run(
        (tx) =>
          tx
            .insert(studentAthletes)
            .values({ ...athlete(b), studentId: a.student.id, schoolYearId: b.year.id }),
        () => b,
      ),
    ).toMatch(/student_athletes_student_fk|violates/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentAthletes),
    );
    expect(seen).toHaveLength(0);
  });
});
