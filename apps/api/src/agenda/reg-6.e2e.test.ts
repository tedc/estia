import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const THURSDAY = '2026-10-22';

/**
 * The school chooses which kinds of assessment count in the daily limit (`countedKinds`); an
 * assessment of a study group (languages, articulations) counts only for its members.
 */
describe.skipIf(!HAS_TEST_DATABASE)('assessment kinds and group assessments (REG-6)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  const plan = (extra: Record<string, unknown> = {}) => ({
    classGroupId: s.classId,
    subjectId: s.subjectId,
    date: THURSDAY,
    kind: 'written',
    description: 'Verifica',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    ids.other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-07-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.other,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    const enrollmentOf = async (studentId: string) =>
      (await s.secretary.get(`/students/${studentId}/enrollments`)).json()[0].id as string;
    for (const [key, name, studentId] of [
      ['german', 'Tedesco', s.studentId],
      ['spanish', 'Spagnolo', ids.other],
    ] as const) {
      ids[key] = await created(
        s.secretary.post('/study-groups', { schoolYearId: s.yearId, kind: 'language', name }),
      );
      await created(
        s.secretary.post(`/study-groups/${ids[key]}/members`, {
          enrollmentIds: [await enrollmentOf(studentId)],
        }),
      );
    }
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the presidenza choose the kinds that count', async () => {
    const settings = { maxPerDay: 2, maxPerWeek: null, countedKinds: ['written', 'practical'] };
    expect(error(await s.teacher.client.post('/school/assessment-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/school/assessment-settings', settings));
    // Two written ones fill the day; orals do not count.
    await created(s.teacher.client.post('/assessments', plan()));
    await created(s.teacher.client.post('/assessments', plan({ kind: 'oral' })));
    await created(s.teacher.client.post('/assessments', plan({ kind: 'oral' })));
    expect((await s.teacher.client.post('/assessments/check', plan())).json().ok).toBe(true);
  });

  it('counts a group assessment only for the students of the group', async () => {
    // Each language group has its own written test: every student has two that day.
    await created(s.teacher.client.post('/assessments', plan({ studyGroupId: ids.german })));
    await created(s.teacher.client.post('/assessments', plan({ studyGroupId: ids.spanish })));
    const check = (await s.teacher.client.post('/assessments/check', plan())).json();
    expect(check.ok).toBe(false);
    expect(check.conflicts).toEqual([{ rule: 'per_day', limit: 2, count: 3, date: THURSDAY }]);
    // Another German test only: the Spanish group is still under the limit, the German one over.
    const german = (
      await s.teacher.client.post('/assessments/check', plan({ studyGroupId: ids.german }))
    ).json();
    expect(german.ok).toBe(false);
  });

  it('returns the group of each assessment in the agenda', async () => {
    const agenda = (
      await s.teacher.client.get(`/classes/${s.classId}/agenda?from=${THURSDAY}&to=${THURSDAY}`)
    ).json();
    const groups = agenda.assessments.map((a: { studyGroupId: string | null }) => a.studyGroupId);
    expect(groups).toContain(ids.german);
    expect(groups).toContain(ids.spanish);
    expect(groups).toContain(null);
  });

  it('refuses a group without students of the class that day', async () => {
    const empty = await created(
      s.secretary.post('/study-groups', {
        schoolYearId: s.yearId,
        kind: 'language',
        name: 'Cinese',
      }),
    );
    for (const path of ['/assessments/check', '/assessments']) {
      expect(error(await s.teacher.client.post(path, plan({ studyGroupId: empty })))).toEqual([
        422,
        'study_group_not_in_class',
      ]);
    }
  });
});
