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
import { schools, studentAnnualMinutes } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("a student's own monte ore (TT-2)", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const entry = (school: SeededSchool, extra: Record<string, unknown> = {}) => ({
    id: newId('studentAnnualMinutes'),
    schoolId: school.school.id,
    studentId: school.student.id,
    schoolYearId: school.year.id,
    annualMinutes: 600 * 60,
    reason: 'reduced_timetable',
    reference: 'Delibera del consiglio di classe n. 3',
    recordedBy: school.teacher.id,
    ...extra,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's entries to itself, cancelled and never edited", async () => {
    const e = entry(a);
    expect(await run((tx) => tx.insert(studentAnnualMinutes).values(e))).toBe('no error');
    expect(
      await run((tx) => tx.insert(studentAnnualMinutes).values(entry(a, { annualMinutes: 0 }))),
    ).toMatch(/student_annual_minutes_minutes_check/);
    expect(
      await run((tx) =>
        tx
          .update(studentAnnualMinutes)
          .set({ annualMinutes: 500 * 60 })
          .where(eq(studentAnnualMinutes.id, e.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(studentAnnualMinutes)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(studentAnnualMinutes.id, e.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(studentAnnualMinutes)
          .set({ cancelledAt: null, cancelledBy: null, cancellationReason: null })
          .where(eq(studentAnnualMinutes.id, e.id)),
      ),
    ).toMatch(/already cancelled/);
    expect(
      await run((tx) => tx.delete(studentAnnualMinutes).where(eq(studentAnnualMinutes.id, e.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(studentAnnualMinutes),
    );
    expect(seen).toEqual([]);
  });

  it('points only at a student and a year of its own school', async () => {
    expect(
      await run((tx) =>
        tx.insert(studentAnnualMinutes).values(entry(a, { studentId: b.student.id })),
      ),
    ).toMatch(/student_annual_minutes_student_fk/);
    expect(
      await run((tx) =>
        tx.insert(studentAnnualMinutes).values(entry(a, { schoolYearId: b.year.id })),
      ),
    ).toMatch(/student_annual_minutes_school_year_fk/);
  });

  it('lets the school choose the reasons it admits and whether the act is required', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            personalMinutesReasons: ['reduced_timetable'],
            personalMinutesReferenceRequired: false,
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
