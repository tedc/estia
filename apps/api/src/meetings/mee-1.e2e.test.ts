import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';
import { addDays } from '../common/dates';

// Three Tuesdays from next week; the second one the school is closed.
let FIRST = addDays(todayInItaly(), 7);
while (isoWeekday(FIRST) !== 2) FIRST = addDays(FIRST, 1);
const CLOSED = addDays(FIRST, 7);
const LAST = addDays(FIRST, 14);

// TASK MEE-1: togli lo skip e fallo passare
/**
 * «Every Tuesday 10–11 in blocks of 10 minutes until a date»: one request creates the slots of
 * every week (`POST /meeting-slots/recurring`), skipping the days the teacher's classes have no
 * lessons (calendar closures) and the slots that would overlap ones already published.
 */
describe.skipIf(!HAS_TEST_DATABASE)('recurring meeting hours (MEE-1)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.secretary.post('/calendar-closures', {
        schoolYearId: s.yearId,
        kind: 'school_closure',
        startsOn: CLOSED,
        endsOn: CLOSED,
        description: 'Chiusura deliberata dal consiglio d’istituto',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  const recurring = (extra: Record<string, unknown> = {}) =>
    s.teacher.client.post('/meeting-slots/recurring', {
      weekday: 2,
      from: '10:00',
      to: '11:00',
      blockMinutes: 10,
      startsOn: FIRST,
      endsOn: LAST,
      location: 'Aula colloqui',
      ...extra,
    });

  it.skip('creates the blocks of every week until the date, skipping the closure', async () => {
    const response = await recurring();
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ created: 12, skippedDates: [CLOSED] });
    const slots = (await s.teacher.client.get('/me/meeting-slots')).json();
    const days = new Set(slots.map((x: { startsAt: string }) => x.startsAt.slice(0, 10)));
    expect([...days].sort()).toEqual([FIRST, LAST]);
    expect(slots.filter((x: { startsAt: string }) => x.startsAt.startsWith(FIRST))).toHaveLength(6);
  });

  it.skip('does not double the blocks already published, and checks its input', async () => {
    expect((await recurring()).json()).toEqual({ created: 0, skippedDates: [CLOSED] });
    expect(error(await recurring({ from: '11:00', to: '10:00' }))).toEqual([
      400,
      'validation_failed',
    ]);
    // At most a school year at a time.
    expect(error(await recurring({ endsOn: addDays(FIRST, 400) }))).toEqual([
      400,
      'range_too_long',
    ]);
    expect(
      error(
        await s.parent.client.post('/meeting-slots/recurring', {
          weekday: 2,
          from: '10:00',
          to: '11:00',
          blockMinutes: 10,
          startsOn: FIRST,
          endsOn: LAST,
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
