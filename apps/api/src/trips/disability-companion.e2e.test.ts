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

const DAY = '2026-11-05';

/**
 * A participant with a PEI needs the extra companions the school chose (one each by default, none
 * automatically if the school says so); the refusal never names who.
 */
describe.skipIf(!HAS_TEST_DATABASE)('field trip with a participant with a disability', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  let trip: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente')).client;
    await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Prima stesura' } },
      }),
    );
    trip = await created(
      s.teacher.client.post('/field-trips', {
        schoolYearId: s.yearId,
        kind: 'outing',
        title: 'Visita agli Uffizi',
        destination: 'Firenze, Galleria degli Uffizi',
        startsOn: DAY,
        endsOn: DAY,
        classGroupIds: [s.classId],
      }),
    );
    await created(
      s.teacher.client.post(`/field-trips/${trip}/authorisation`, {
        body: 'Autorizzo mio figlio a partecipare alla visita agli Uffizi.',
        deadline: '2099-01-01',
      }),
    );
    const [request] = (await s.parent.client.get('/me/consent-requests')).json();
    await created(
      s.parent.client.post(`/consent-requests/${request.requestId}/answer`, { answer: 'accepted' }),
    );
    const companion = await created(
      s.teacher.client.post(`/field-trips/${trip}/companions`, { teacherId: s.teacher.userId }),
    );
    // The duty of supervision taken on (HYB-2): the approval waits for it by default.
    await created(s.teacher.client.post(`/trip-companions/${companion}/commitment`, {}));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the approval without the extra companion, as the school chose by default', async () => {
    expect((await s.teacher.client.get('/school/organisation-settings')).json()).toMatchObject({
      tripDisabilityCompanionRatio: 1,
    });
    const refused = await principal.post(`/field-trips/${trip}/approve`, {});
    expect(error(refused)).toEqual([422, 'extra_companion_required']);
    expect(refused.body).not.toMatch(/Giulia|Verdi|PEI/);
  });

  it('approves with one companion once the school adds none automatically', async () => {
    const choice = { convocationNoticeDays: 5, studentsPerCompanion: 15 };
    expect(
      error(
        await s.teacher.client.post('/school/organisation-settings', {
          ...choice,
          tripDisabilityCompanionRatio: null,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.post('/school/organisation-settings', {
        ...choice,
        tripDisabilityCompanionRatio: null,
      }),
    );
    // An older client leaving the choice out does not reset it.
    await created(principal.post('/school/organisation-settings', choice));
    expect((await s.teacher.client.get('/school/organisation-settings')).json()).toMatchObject({
      tripDisabilityCompanionRatio: null,
    });
    await created(principal.post(`/field-trips/${trip}/approve`, {}));
  });
});
