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

/** A field trip with participants, companions, authorisations, approval and its effects. */
describe.skipIf(!HAS_TEST_DATABASE)('field trips, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is proposed by a teacher of the class, with its students as participants', async () => {
    const trip = {
      schoolYearId: s.yearId,
      kind: 'outing',
      title: 'Visita agli Uffizi',
      destination: 'Firenze, Galleria degli Uffizi',
      startsOn: DAY,
      endsOn: DAY,
      classGroupIds: [s.classId],
    };
    expect(error(await s.otherTeacher.client.post('/field-trips', trip))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(
      error(
        await s.teacher.client.post('/field-trips', {
          ...trip,
          endsOn: '2026-11-06',
          fromSlot: 1,
          toSlot: 2,
        }),
      ),
    ).toEqual([400, 'slots_invalid']);
    ids.trip = await created(s.teacher.client.post('/field-trips', trip));
    const detail = (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();
    expect(detail.participants).toMatchObject([{ studentId: s.studentId, authorisation: null }]);
    expect(detail.requiredCompanions).toBe(0);
  });

  it('is approved only with authorised participants and enough companions', async () => {
    expect(error(await s.secretary.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'no_authorised_participants',
    ]);
    await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/authorisation`, {
        body: 'Autorizzo mio figlio a partecipare alla visita agli Uffizi.',
        deadline: '2099-01-01',
      }),
    );
    const [request] = (await s.parent.client.get('/me/consent-requests')).json();
    await created(
      s.parent.client.post(`/consent-requests/${request.requestId}/answer`, { answer: 'accepted' }),
    );
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'not_enough_companions',
    ]);
    await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/companions`, { teacherId: s.teacher.userId }),
    );
    await created(principal.client.post(`/field-trips/${ids.trip}/approve`, {}));
    expect(
      error(
        await s.teacher.client.post(`/field-trips/${ids.trip}/participants`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'trip_approved']);
  });

  it('moves the participants out of class, present, and takes the hours off the cockpit', async () => {
    const roll = (
      await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${DAY}&slot=3`)
    ).json();
    expect(roll.students[0]).toMatchObject({ status: 'out_of_class', activity: 'field_trip' });
    expect(
      error(
        await s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date: DAY,
          kind: 'hourly_absence',
          slot: 3,
          minutes: 60,
        }),
      ),
    ).toEqual([422, 'student_out_of_class']);
    const today = (await s.teacher.client.get(`/me/today?date=${DAY}`)).json();
    expect(today.unsignedHours).toEqual([]);
    expect(today.classesWithoutLessons).toMatchObject([
      { reason: 'field_trip', name: 'Visita agli Uffizi' },
    ]);
  });

  it('is listed for the families of the class', async () => {
    const list = (await s.parent.client.get(`/classes/${s.classId}/field-trips`)).json();
    expect(list).toMatchObject([{ id: ids.trip, title: 'Visita agli Uffizi' }]);
    expect(error(await s.parent.client.get(`/field-trips/${ids.trip}`))).toEqual([
      403,
      'not_your_trip',
    ]);
  });
});
