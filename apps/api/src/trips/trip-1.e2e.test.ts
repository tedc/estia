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

const DAY = '2026-11-05';

// TASK TRIP-1: togli lo skip e fallo passare.
// A participant with a PEI in force needs one more companion (C.M. 291/1992, usually the support
// teacher: «Da verificare», the number per student becomes a school parameter with a decision in
// docs/decisions.md). `requiredCompanions` counts it; the trip detail and the refusal never say
// which student or why (no PEI exposed: special-category data, SEC-1).
// Permission tests that must stay green: apps/api/src/trips/trips.e2e.test.ts (`not_your_class`,
// `role_required`, `not_your_trip`, `student_not_in_trip_classes`).
describe.skip('trips: one more companion for a student with a PEI (TRIP-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let support: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    support = await addMember(s, 'teacher', 'Prof. Sostegno');
    await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { obiettivi: { text: 'Autonomia negli spostamenti' } },
      }),
    );
    ids.trip = await created(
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
      s.teacher.client.post(`/field-trips/${ids.trip}/authorisation`, {
        body: 'Autorizzo mia figlia a partecipare alla visita agli Uffizi.',
        deadline: '2099-01-01',
      }),
    );
    const [request] = (await s.parent.client.get('/me/consent-requests')).json();
    await created(
      s.parent.client.post(`/consent-requests/${request.requestId}/answer`, { answer: 'accepted' }),
    );
    await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/companions`, { teacherId: s.teacher.userId }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the approval without the extra companion, without naming the PEI', async () => {
    const detail = (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();
    expect(detail.requiredCompanions).toBe(2);
    expect(JSON.stringify(detail)).not.toMatch(/pei|plan|sostegno|disabil/i);
    const refused = await principal.client.post(`/field-trips/${ids.trip}/approve`, {});
    expect(error(refused)).toEqual([422, 'not_enough_companions']);
    expect(refused.body).not.toMatch(/pei|Verdi|Giulia/i);
  });

  it('approves once the extra companion is there', async () => {
    await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/companions`, { teacherId: support.userId }),
    );
    await created(principal.client.post(`/field-trips/${ids.trip}/approve`, {}));
  });
});
