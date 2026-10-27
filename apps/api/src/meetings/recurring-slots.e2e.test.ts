import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** «Ogni martedì 10-11 a blocchi di 10 minuti» until a date, without the closed days. Dates in the
 * future: slots already past are not made. */
describe.skipIf(!HAS_TEST_DATABASE)('recurring reception hours', () => {
  let h: Harness;
  let s: SchoolFixture;
  const rule = {
    weekday: 2,
    from: '10:00',
    to: '11:00',
    blockMinutes: 10,
    startsOn: '2027-01-11',
    until: '2027-01-26',
    location: 'Aula colloqui',
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.secretary.post('/calendar-closures', {
        schoolYearId: s.yearId,
        kind: 'school_closure',
        startsOn: '2027-01-19',
        endsOn: '2027-01-19',
        description: 'Chiusura deliberata dal consiglio d’istituto',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('makes the slots of every Tuesday until the date, skipping the closure', async () => {
    const result = (await s.teacher.client.post('/meeting-slots/recurring', rule)).json();
    expect(result.ids).toHaveLength(12);
    expect(result.skippedDays).toEqual(['2027-01-19']);
    const mine = (
      await s.teacher.client.get('/me/meeting-slots?from=2027-01-11&to=2027-01-26')
    ).json();
    expect(mine.map((m: { startsAt: string }) => m.startsAt.slice(0, 16))).toEqual([
      ...[0, 10, 20, 30, 40, 50].map((m) => `2027-01-12T09:${String(m).padStart(2, '0')}`),
      ...[0, 10, 20, 30, 40, 50].map((m) => `2027-01-26T09:${String(m).padStart(2, '0')}`),
    ]);
  });

  it('leaves out what overlaps, and is for teachers only', async () => {
    const again = (await s.teacher.client.post('/meeting-slots/recurring', rule)).json();
    expect(again).toMatchObject({ ids: [], overlapping: 12 });
    expect(error(await s.parent.client.post('/meeting-slots/recurring', rule))).toEqual([
      403,
      expect.any(String),
    ]);
  });
});
