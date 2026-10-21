import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

const STRIKE_DAY = '2026-10-30';

// TASK COM-2: togli lo skip e fallo passare
/**
 * From the strike declarations the presidenza publishes to the families of the classes touched a
 * communication with the hours not guaranteed (`POST /communications/:id/strike-notice`): by class
 * and hour only, never who strikes nor their subject. The rule on the essential services
 * (L. 146/1990 and the school's agreement) stays a «Da verificare» decision.
 */
describe.skipIf(!HAS_TEST_DATABASE)('strike: hours not guaranteed to the families (COM-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente Neri')).client;
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    for (const slot of [1, 2])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: posts[0].id,
          weekday: isoWeekday(STRIKE_DAY),
          slot,
          validFrom: '2026-09-14',
        }),
      );
    ids.strike = await created(
      principal.post('/circulars', {
        title: 'Sciopero del 30 ottobre',
        body: 'Comparto scuola, intera giornata.',
        audience: { scope: 'school', roles: ['teacher'] },
        adhesion: { kind: 'strike' },
      }),
    );
    await created(principal.post(`/circulars/${ids.strike}/publish`));
    await created(
      s.teacher.client.post(`/communications/${ids.strike}/adhesion`, { choice: 'join' }),
    );
    await created(
      s.otherTeacher.client.post(`/communications/${ids.strike}/adhesion`, { choice: 'not_join' }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('publishes to the families of the classes touched the hours not guaranteed', async () => {
    expect(
      error(
        await s.teacher.client.post(`/communications/${ids.strike}/strike-notice`, {
          date: STRIKE_DAY,
        }),
      ),
    ).toEqual([403, 'role_required']);
    const notice = (
      await principal.post(`/communications/${ids.strike}/strike-notice`, { date: STRIKE_DAY })
    ).json();
    expect(notice).toMatchObject({
      communicationId: expect.any(String),
      classes: [{ classGroupId: s.classId, slots: [1, 2] }],
    });
    const [received] = (await s.parent.client.get('/me/communications')).json();
    expect(received.id).toBe(notice.communicationId);
    expect(received.body).toMatch(/1ª.*2ª ora|ore 1.*2/);
    // Never who strikes, nor the subject that would reveal it.
    expect(received.body).not.toMatch(/Rossi|Storia dell’arte/);
  });

  it.skip('is only for a strike circular, once per date', async () => {
    const plain = await created(
      principal.post('/circulars', {
        title: 'Collegio dei docenti',
        body: 'Convocazione.',
        audience: { scope: 'school', roles: ['teacher'] },
      }),
    );
    expect(
      error(await principal.post(`/communications/${plain}/strike-notice`, { date: STRIKE_DAY })),
    ).toEqual([422, 'not_a_strike']);
    expect(
      error(
        await principal.post(`/communications/${ids.strike}/strike-notice`, { date: STRIKE_DAY }),
      ),
    ).toEqual([409, 'already_exists']);
  });
});
