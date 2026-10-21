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
import { calendarClosures, schools, schoolYears } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('school calendar', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (school: SeededSchool, work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));
  const closure = (
    school: SeededSchool,
    overrides: Partial<typeof calendarClosures.$inferInsert> = {},
  ) => ({
    id: newId('calendarClosure'),
    schoolId: school.school.id,
    schoolYearId: school.year.id,
    kind: 'vacation' as const,
    startsOn: '2026-12-23',
    endsOn: '2027-01-06',
    description: 'Vacanze di Natale',
    recordedBy: school.teacher.id,
    ...overrides,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants dates in order and one scope, and is cancelled, never edited', async () => {
    expect(
      await run(a, (tx) =>
        tx.insert(calendarClosures).values(closure(a, { endsOn: '2026-12-01' })),
      ),
    ).toMatch(/calendar_closures_dates_check/);
    const valid = closure(a);
    expect(await run(a, (tx) => tx.insert(calendarClosures).values(valid))).toBe('no error');
    expect(
      await run(a, (tx) =>
        tx
          .update(calendarClosures)
          .set({ endsOn: '2027-01-07' })
          .where(eq(calendarClosures.id, valid.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run(a, (tx) => tx.delete(calendarClosures).where(eq(calendarClosures.id, valid.id))),
    ).toMatch(/permission denied/);
    expect(
      await run(a, (tx) =>
        tx
          .update(calendarClosures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: ' ' })
          .where(eq(calendarClosures.id, valid.id)),
      ),
    ).toMatch(/author and reason/);
  });

  it("refuses a closure for another school's class and hides it from other schools", async () => {
    expect(
      await run(a, (tx) =>
        tx.insert(calendarClosures).values(closure(a, { classGroupId: b.classGroup.id })),
      ),
    ).toMatch(/foreign key/);
    const rows = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(calendarClosures),
    );
    expect(rows).toEqual([]);
  });

  it('lets a school change only its own calendar settings', async () => {
    expect(
      await run(a, (tx) =>
        tx
          .update(schools)
          .set({ lessonWeekdays: [1, 2, 3, 4, 5] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run(a, (tx) =>
        tx.update(schools).set({ name: 'Altro' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run(a, (tx) => tx.update(schools).set({ lessonWeekdays: [8] }))).toMatch(
      /schools_lesson_weekdays_check/,
    );
    await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .update(schools)
        .set({ annualMinutesBasis: 'teaching_weeks' })
        .where(eq(schools.id, b.school.id)),
    );
    const [other] = await dbs.owner.select().from(schools).where(eq(schools.id, b.school.id));
    expect(other?.annualMinutesBasis).toBe('calendar');
  });

  it('keeps the lesson dates inside the school year', async () => {
    expect(
      await run(a, (tx) =>
        tx
          .update(schoolYears)
          .set({ lessonsStartOn: '2026-08-14', lessonsEndOn: '2027-06-09' })
          .where(eq(schoolYears.id, a.year.id)),
      ),
    ).toMatch(/school_years_lessons_check/);
    expect(
      await run(a, (tx) =>
        tx
          .update(schoolYears)
          .set({ lessonsStartOn: '2026-09-14' })
          .where(eq(schoolYears.id, a.year.id)),
      ),
    ).toMatch(/school_years_lessons_check/);
  });
});
