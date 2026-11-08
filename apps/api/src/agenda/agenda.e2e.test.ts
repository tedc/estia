import { schools } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const THURSDAY = '2026-10-22';

/** Conflicts are caught before they happen: the check warns, the save refuses. */
describe.skipIf(!HAS_TEST_DATABASE)('agenda and assessments, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const plan = (date: string, kind = 'written') => ({
    classGroupId: s.classId,
    subjectId: s.subjectId,
    date,
    kind,
    description: 'Il Gotico',
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('plans up to the daily limit, warns and then refuses', async () => {
    await created(s.teacher.client.post('/assessments', plan(THURSDAY)));
    const second = await created(s.teacher.client.post('/assessments', plan(THURSDAY, 'oral')));
    const check = await s.teacher.client.post('/assessments/check', plan(THURSDAY));
    expect(check.statusCode).toBe(200);
    expect(check.json()).toEqual({
      ok: false,
      limits: {
        maxPerDay: 2,
        maxPerWeek: null,
        countedKinds: ['written', 'oral', 'practical', 'graphic'],
      },
      conflicts: [{ rule: 'per_day', limit: 2, count: 3, date: THURSDAY }],
    });
    expect(error(await s.teacher.client.post('/assessments', plan(THURSDAY)))).toEqual([
      422,
      'assessment_limit_exceeded',
    ]);
    // A cancelled assessment frees its place.
    await created(s.teacher.client.post(`/assessments/${second}/cancel`, { reason: 'assemblea' }));
    expect((await s.teacher.client.post('/assessments/check', plan(THURSDAY))).json().ok).toBe(
      true,
    );
  });

  it('applies the weekly limit when the school sets one', async () => {
    await h.owner.db
      .update(schools)
      .set({ maxAssessmentsPerWeek: 2 })
      .where(eq(schools.id, s.schoolId));
    await created(s.teacher.client.post('/assessments', plan('2026-10-19')));
    const check = (await s.teacher.client.post('/assessments/check', plan('2026-10-23'))).json();
    expect(check.conflicts).toEqual([
      { rule: 'per_week', limit: 2, count: 3, from: '2026-10-19', to: '2026-10-25' },
    ]);
    // The next week is free.
    await created(s.teacher.client.post('/assessments', plan('2026-10-26')));
  });

  it('keeps teachers to their classes and their own assessments', async () => {
    expect(error(await s.otherTeacher.client.post('/assessments', plan('2026-11-02')))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(
      error(await s.otherTeacher.client.post('/assessments/check', plan('2026-11-02'))),
    ).toEqual([403, 'not_your_class']);
    const mine = await created(s.teacher.client.post('/assessments', plan('2026-11-03')));
    expect(
      error(await s.otherTeacher.client.post(`/assessments/${mine}/cancel`, { reason: 'non mia' })),
    ).toEqual([403, 'not_your_assessment']);
  });

  it('shows the family the agenda: assessments and homework', async () => {
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: '2026-10-20',
        slot: 3,
        topic: 'Le cattedrali',
        homework: 'Leggere pagine 40-45',
      }),
    );
    const response = await s.parent.client.get(
      `/classes/${s.classId}/agenda?from=2026-10-19&to=2026-10-25`,
    );
    expect(response.statusCode).toBe(200);
    const agenda = response.json();
    expect(agenda.assessments.map((a: { date: string }) => a.date)).toEqual([
      '2026-10-19',
      THURSDAY,
    ]);
    expect(agenda.homework).toMatchObject([
      { date: '2026-10-20', slot: 3, homework: 'Leggere pagine 40-45' },
    ]);
  });

  it('refuses the agenda of a class the person does not follow', async () => {
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(error(await stranger.client.get(`/classes/${s.classId}/agenda`))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(error(await s.parent.client.get(`/classes/${s.otherClassId}/agenda`))).toEqual([
      403,
      'not_your_class',
    ]);
  });

  it('validates the kind', async () => {
    expect(error(await s.teacher.client.post('/assessments', plan(THURSDAY, 'quiz')))).toEqual([
      400,
      'validation_failed',
    ]);
  });
});
