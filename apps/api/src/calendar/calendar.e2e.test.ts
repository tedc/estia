import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** Lesson days, holidays and closures; the monte ore follows the calendar. */
describe.skipIf(!HAS_TEST_DATABASE)('school calendar, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  const closure = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    kind: 'school_closure',
    startsOn: '2026-11-09',
    endsOn: '2026-11-09',
    description: 'Chiusura deliberata dal consiglio d’istituto',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('sets the lesson dates and the settings, each with its role', async () => {
    const dates = { lessonsStartOn: '2026-11-02', lessonsEndOn: '2026-11-14' };
    expect(
      error(await s.teacher.client.post(`/school-years/${s.yearId}/lesson-dates`, dates)),
    ).toEqual([403, 'role_required']);
    await created(s.secretary.post(`/school-years/${s.yearId}/lesson-dates`, dates));
    expect(
      error(
        await s.secretary.post(`/school-years/${s.yearId}/lesson-dates`, {
          lessonsStartOn: '2026-08-01',
          lessonsEndOn: '2026-11-14',
        }),
      ),
    ).toEqual([400, 'outside_school_year']);
    const settings = { lessonWeekdays: [1, 2, 3, 4, 5], annualMinutesBasis: 'calendar' };
    expect(error(await s.secretary.post('/school/calendar-settings', settings))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/school/calendar-settings', settings));
  });

  it('refuses closures out of the year or with two scopes', async () => {
    const campusId = await created(s.secretary.post('/campuses', { name: 'Sede staccata' }));
    expect(
      error(
        await s.secretary.post(
          '/calendar-closures',
          closure({ campusId, classGroupId: s.classId }),
        ),
      ),
    ).toEqual([400, 'one_scope_only']);
    expect(
      error(
        await s.secretary.post(
          '/calendar-closures',
          closure({ startsOn: '2027-09-01', endsOn: '2027-09-02' }),
        ),
      ),
    ).toEqual([400, 'outside_school_year']);
    expect(error(await s.teacher.client.post('/calendar-closures', closure()))).toEqual([
      403,
      'role_required',
    ]);
    // Elections in the other campus: not for this class.
    await created(
      s.secretary.post(
        '/calendar-closures',
        closure({ kind: 'suspension', campusId, startsOn: '2026-11-11', endsOn: '2026-11-11' }),
      ),
    );
  });

  it('computes the monte ore from the lesson days of the class', async () => {
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    for (const weekday of [1, 3])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: teachings[0].id,
          weekday,
          slot: 1,
          validFrom: '2026-09-01',
        }),
      );
    const annual = () =>
      s.secretary.get(`/classes/${s.classId}/timetable?on=2026-11-04`).then((r) => r.json());
    // Mondays 2 and 9, Wednesdays 4 and 11 November: 4 hours.
    expect(await annual()).toMatchObject({ annualMinutes: 240, annualMinutesSource: 'calendar' });
    const closed = await created(s.secretary.post('/calendar-closures', closure()));
    expect((await annual()).annualMinutes).toBe(180);
    await created(
      s.secretary.post(`/calendar-closures/${closed}/cancel`, { reason: 'delibera revocata' }),
    );
    expect((await annual()).annualMinutes).toBe(240);
    await created(
      principal.client.post('/school/calendar-settings', {
        lessonWeekdays: [1, 2, 3, 4, 5],
        annualMinutesBasis: 'teaching_weeks',
      }),
    );
    expect(await annual()).toMatchObject({
      annualMinutes: 120 * 33,
      annualMinutesSource: 'timetable',
    });
  });

  it('shows the calendar to the families, day by day', async () => {
    await created(
      s.secretary.post(
        '/calendar-closures',
        closure({
          kind: 'local_holiday',
          startsOn: '2026-11-03',
          endsOn: '2026-11-03',
          description: 'Santo patrono',
        }),
      ),
    );
    const year = (await s.parent.client.get(`/school-years/${s.yearId}/calendar`)).json();
    expect(year.nationalHolidays.map((d: { date: string }) => d.date)).toContain('2026-12-08');
    // 2–14 November, Monday to Friday: 10 days, minus the patron saint.
    expect(year.lessonDays).toBe(9);
    const week = (
      await s.parent.client.get(`/classes/${s.classId}/calendar?from=2026-11-01&to=2026-11-07`)
    ).json();
    expect(week.lessonDays).toBe(4);
    // 1 November is a holiday, but lessons start on the 2nd.
    expect(week.days.map((d: { reason: string | null }) => d.reason)).toEqual([
      'outside_lessons',
      null,
      'local_holiday',
      null,
      null,
      null,
      'not_a_lesson_weekday',
    ]);
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(error(await stranger.client.get(`/classes/${s.classId}/calendar`))).toEqual([
      403,
      'not_your_class',
    ]);
  });
});
