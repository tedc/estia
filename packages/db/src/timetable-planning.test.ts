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
import {
  teacherTimetableTerms,
  teachingLoads,
  teachings,
  timetableDrafts,
  timetableParallelSets,
  timetableSettings,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('the data of the timetable generator', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  let teachingId: string;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const settings = (over: Partial<typeof timetableSettings.$inferInsert> = {}) => ({
    id: newId('timetableSettings'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    days: [1, 2, 3, 4, 5],
    morningSlots: 6,
    afternoonDays: [2, 4],
    afternoonSlots: 2,
    profile: 'professionale' as const,
    updatedBy: a.teacher.id,
    ...over,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    teachingId = newId('teaching');
    await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.insert(teachings).values({
        id: teachingId,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        teacherId: a.teacher.id,
        classGroupId: a.classGroup.id,
        subjectId: a.subject.id,
      }),
    );
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one school week per year, with afternoons only on school days', async () => {
    const s = settings();
    expect(await run((tx) => tx.insert(timetableSettings).values(s))).toBe('no error');
    expect(await run((tx) => tx.insert(timetableSettings).values(settings()))).toMatch(
      /timetable_settings_year_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(timetableSettings)
          .set({ afternoonDays: [6] })
          .where(eq(timetableSettings.id, s.id)),
      ),
    ).toMatch(/timetable_settings_days_check/);
    expect(
      await run((tx) =>
        tx
          .update(timetableSettings)
          .set({ morningSlots: 8, afternoonSlots: 5 })
          .where(eq(timetableSettings.id, s.id)),
      ),
    ).toMatch(/timetable_settings_slots_check/);
    expect(
      await run((tx) =>
        tx
          .update(timetableSettings)
          .set({ acceptsWishes: true })
          .where(eq(timetableSettings.id, s.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(timetableSettings).where(eq(timetableSettings.id, s.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(timetableSettings)),
    ).toEqual([]);
  });

  it('keeps the school’s rules for the wishes, with the current behaviour as default (ORA-5)', async () => {
    const s = settings({ schoolYearId: b.year.id, schoolId: b.school.id, updatedBy: b.teacher.id });
    expect(
      await run(
        (tx) => tx.insert(timetableSettings).values(s),
        () => b,
      ),
    ).toBe('no error');
    const [row] = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(timetableSettings).where(eq(timetableSettings.id, s.id)),
    );
    expect(row?.wishesDeadline).toBeNull();
    expect(row?.wishKinds).toEqual(['free_day', 'start_from', 'end_by']);
    expect(row?.wishesMinFreeDays).toBe(1);
    const update = (set: Partial<typeof timetableSettings.$inferInsert>) =>
      run(
        (tx) => tx.update(timetableSettings).set(set).where(eq(timetableSettings.id, s.id)),
        () => b,
      );
    expect(
      await update({ wishesDeadline: '2026-11-20', wishKinds: ['free_day'], wishesMinFreeDays: 2 }),
    ).toBe('no error');
    expect(await update({ wishKinds: ['lunch'] })).toMatch(/timetable_settings_wishes_check/);
    expect(await update({ wishesMinFreeDays: 7 })).toMatch(/timetable_settings_wishes_check/);
  });

  it('gives a teaching post its weekly load, inside its school', async () => {
    const load = {
      id: newId('teachingLoad'),
      schoolId: a.school.id,
      teachingId,
      weeklyHours: 4,
      blockSize: 2,
      maxPerDay: 2,
      updatedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(teachingLoads).values(load))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(teachingLoads).set({ blockSize: 3 }).where(eq(teachingLoads.id, load.id)),
      ),
    ).toMatch(/teaching_loads_max_check/);
    expect(
      await run(
        (tx) =>
          tx.insert(teachingLoads).values({
            ...load,
            id: newId('teachingLoad'),
            schoolId: b.school.id,
            updatedBy: b.teacher.id,
          }),
        () => b,
      ),
    ).toMatch(/teaching_loads_teaching_fk/);
  });

  it('keeps the hours away and the wishes of a teacher, one row per year', async () => {
    const terms = {
      id: newId('teacherTimetableTerms'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      teacherId: a.teacher.id,
      unavailable: [{ day: 1, slot: 1 }],
      freeDayAmong: [5],
      startFrom: 2,
      updatedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(teacherTimetableTerms).values(terms))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(teacherTimetableTerms).values({ ...terms, id: newId('teacherTimetableTerms') }),
      ),
    ).toMatch(/teacher_timetable_terms_unique/);
    expect(
      await run((tx) =>
        tx
          .update(teacherTimetableTerms)
          .set({ startFrom: 5, endBy: 3 })
          .where(eq(teacherTimetableTerms.id, terms.id)),
      ),
    ).toMatch(/teacher_timetable_terms_wish_check/);
    expect(
      await run((tx) =>
        tx
          .update(teacherTimetableTerms)
          .set({ teacherId: b.teacher.id })
          .where(eq(teacherTimetableTerms.id, terms.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('keeps the lessons at the same time of a year in its school, archived not deleted', async () => {
    const set = {
      id: newId('timetableParallelSet'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      name: 'Religione e alternativa, classi prime',
      teachingIds: [teachingId, newId('teaching')],
      updatedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(timetableParallelSets).values(set))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(timetableParallelSets)
          .values({ ...set, id: newId('timetableParallelSet'), teachingIds: [teachingId] }),
      ),
    ).toMatch(/timetable_parallel_sets_name_check/);
    expect(
      await run((tx) =>
        tx
          .update(timetableParallelSets)
          .set({ name: 'Religione e alternativa', archivedAt: new Date() })
          .where(eq(timetableParallelSets.id, set.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(timetableParallelSets)
          .set({ schoolYearId: b.year.id })
          .where(eq(timetableParallelSets.id, set.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(timetableParallelSets).where(eq(timetableParallelSets.id, set.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run(
        (tx) =>
          tx.insert(timetableParallelSets).values({
            ...set,
            id: newId('timetableParallelSet'),
            schoolId: b.school.id,
            updatedBy: b.teacher.id,
          }),
        () => b,
      ),
    ).toMatch(/timetable_parallel_sets_school_year_fk/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(timetableParallelSets)),
    ).toEqual([]);
  });

  it('keeps a draft in its school; the worker changes its status, nothing else', async () => {
    const draft = {
      id: newId('timetableDraft'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      seed: 1,
      iterations: 5000,
      input: { lessons: [] },
      lessonPosts: {},
      requestedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(timetableDrafts).values(draft))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(timetableDrafts)
          .set({ status: 'running' })
          .where(eq(timetableDrafts.id, draft.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(timetableDrafts).set({ seed: 2 }).where(eq(timetableDrafts.id, draft.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(timetableDrafts).where(eq(timetableDrafts.id, draft.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(timetableDrafts)),
    ).toEqual([]);
  });

  it('changes a draft by hand and locks its hours; a regenerated draft points inside its school', async () => {
    const draft = {
      id: newId('timetableDraft'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      seed: 1,
      iterations: 5000,
      input: { lessons: [] },
      lessonPosts: {},
      requestedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(timetableDrafts).values(draft))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(timetableDrafts)
          .set({
            result: { placements: [] },
            locked: [{ classId: a.classGroup.id, day: 1, slot: 1 }],
            editedAt: new Date(),
            editedBy: a.teacher.id,
          })
          .where(eq(timetableDrafts.id, draft.id)),
      ),
    ).toBe('no error');
    const next = { ...draft, id: newId('timetableDraft'), basedOn: draft.id };
    expect(await run((tx) => tx.insert(timetableDrafts).values(next))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(timetableDrafts).set({ basedOn: null }).where(eq(timetableDrafts.id, next.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run(
        (tx) =>
          tx.insert(timetableDrafts).values({
            ...draft,
            id: newId('timetableDraft'),
            schoolId: b.school.id,
            schoolYearId: b.year.id,
            requestedBy: b.teacher.id,
            basedOn: draft.id,
          }),
        () => b,
      ),
    ).toMatch(/timetable_drafts_based_on_fk/);
  });
});
