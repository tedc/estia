import { addDays, isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
// A Monday at least a week ahead, inside the lesson period set below.
let MONDAY = addDays(today, 7);
while (isoWeekday(MONDAY) !== 1) MONDAY = addDays(MONDAY, 1);

// TASK PERS-7: togli lo skip e fallo passare.
// CCNL scuola 2007, art. 13, c. 9: a teacher takes at most 6 days of ferie during the lesson
// period (the days between `lessonsStartOn` and `lessonsEndOn` of the school calendar, closures
// excluded); outside it, the ordinary limit only. ATA personnel are not limited this way. The 6
// becomes a school parameter in the staff leave settings (`holidayLessonDaysPerYear`, default 6),
// with a «Da verificare» decision in docs/decisions.md, together with the decision about the
// request of the visita fiscale (who asks it, from which day of illness: not in the register?).
// The rule lives in packages/domain/src/staff-requests.ts (`checkStaffRequest`, new refusal
// `holiday_lesson_days_exceeded`).
describe.skip('personnel desk: ferie of teachers during the lessons (PERS-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let caretaker: { userId: string; client: Client };
  const holiday = (startsOn: string, endsOn: string) => ({ kind: 'holiday', startsOn, endsOn });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    caretaker = await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    await created(
      s.secretary.post(`/school-years/${s.yearId}/lesson-dates`, {
        lessonsStartOn: '2026-09-14',
        lessonsEndOn: '2027-06-10',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses a teacher more than 6 days of ferie during the lessons', async () => {
    // Monday to the next Monday: 7 lesson days.
    expect(
      error(await s.teacher.client.post('/staff-requests', holiday(MONDAY, addDays(MONDAY, 7)))),
    ).toEqual([422, 'holiday_lesson_days_exceeded']);
    // Monday to Saturday: 6, allowed; one more day later in the year is not.
    await created(s.teacher.client.post('/staff-requests', holiday(MONDAY, addDays(MONDAY, 5))));
    const later = addDays(MONDAY, 14);
    expect(error(await s.teacher.client.post('/staff-requests', holiday(later, later)))).toEqual([
      422,
      'holiday_lesson_days_exceeded',
    ]);
  });

  it('leaves the summer and the ATA personnel to the ordinary limit', async () => {
    await created(s.teacher.client.post('/staff-requests', holiday('2027-07-05', '2027-07-16')));
    await created(caretaker.client.post('/staff-requests', holiday(MONDAY, addDays(MONDAY, 7))));
  });
});
