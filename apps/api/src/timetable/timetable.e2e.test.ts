import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';

const TODAY = todayInItaly();
const WEEKDAY = isoWeekday(TODAY);
const OTHER_WEEKDAY = (WEEKDAY % 6) + 1;

/** The timetable tells the exact hours to sign and gives the annual minutes for validity. */
describe.skipIf(!HAS_TEST_DATABASE)('weekly timetable, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const entry = (teachingId: string | undefined, weekday: number, slot: number, extra = {}) => ({
    teachingId,
    weekday,
    slot,
    validFrom: '2026-09-14',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    ids.art = posts[0].id;
    ids.maths = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.colleague = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.subjectId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the administration build the timetable', async () => {
    ids.first = await created(s.secretary.post('/timetable-entries', entry(ids.art, WEEKDAY, 1)));
    ids.second = await created(s.secretary.post('/timetable-entries', entry(ids.art, WEEKDAY, 2)));
    await created(s.secretary.post('/timetable-entries', entry(ids.art, OTHER_WEEKDAY, 1)));
    await created(s.secretary.post('/timetable-entries', entry(ids.colleague, WEEKDAY, 1)));
    expect(
      error(await s.teacher.client.post('/timetable-entries', entry(ids.art, WEEKDAY, 3))),
    ).toEqual([403, 'role_required']);
  });

  it('refuses a teacher in two places, a duplicate hour and dates outside the year', async () => {
    expect(
      error(await s.secretary.post('/timetable-entries', entry(ids.maths, WEEKDAY, 1))),
    ).toEqual([422, 'teacher_double_booked']);
    expect(error(await s.secretary.post('/timetable-entries', entry(ids.art, WEEKDAY, 1)))).toEqual(
      [422, 'timetable_entry_exists'],
    );
    expect(
      error(
        await s.secretary.post(
          '/timetable-entries',
          entry(ids.art, WEEKDAY, 5, { validFrom: '2026-08-01' }),
        ),
      ),
    ).toEqual([400, 'outside_school_year']);
  });

  it('shows the class timetable and its annual minutes, to the family too', async () => {
    const timetable = (await s.parent.client.get(`/classes/${s.classId}/timetable`)).json();
    expect(timetable).toMatchObject({
      weeklyMinutes: 180,
      annualMinutes: 180 * 33,
      annualMinutesSource: 'timetable',
    });
    expect(timetable.entries).toHaveLength(3);
    expect(timetable.entries[0]).toMatchObject({
      subjectName: 'Storia dell’arte',
      teacherName: 'Prof. Rossi',
    });
  });

  it('computes year validity from the timetable', async () => {
    const overview = (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json();
    expect(overview.validity).toMatchObject({ status: 'ok', allowedAbsentMinutes: (180 * 33) / 4 });
  });

  // `/me/today` reads the real date: on a Sunday there is no lesson day to sign.
  it.skipIf(WEEKDAY === 7)('tells the teacher the exact hours still to sign today', async () => {
    const before = (await s.teacher.client.get('/me/today')).json().unsignedHours;
    expect(before.map((u: { slot: number; basis: string }) => [u.slot, u.basis])).toEqual([
      [1, 'timetable'],
      [2, 'timetable'],
    ]);
    await created(
      s.teacher.client.post('/lessons', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: TODAY,
        slot: 1,
        topic: 'Giotto',
      }),
    );
    const after = (await s.teacher.client.get('/me/today')).json().unsignedHours;
    expect(after.map((u: { slot: number }) => u.slot)).toEqual([2]);
  });

  it('ends an hour, only earlier, keeping its history', async () => {
    await created(
      s.secretary.post(`/timetable-entries/${ids.second}/end`, { validTo: '2026-10-01' }),
    );
    expect(
      error(
        await s.secretary.post(`/timetable-entries/${ids.second}/end`, { validTo: '2026-12-01' }),
      ),
    ).toEqual([422, 'rule_violated']);
    const past = (await s.secretary.get(`/classes/${s.classId}/timetable?on=2026-09-30`)).json();
    expect(past.entries).toHaveLength(3);
    const now = (await s.secretary.get(`/classes/${s.classId}/timetable?on=2026-10-05`)).json();
    expect(now.entries).toHaveLength(2);
  });
});
