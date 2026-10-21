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

/** A study trip paid in two instalments, and how its payments stand student by student. */
describe.skipIf(!HAS_TEST_DATABASE)('instalments of a trip', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: Client;
  let tripId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = (await addMember(s, 'dsga', 'DSGA Ferri')).client;
    for (const [key, student] of [
      ['anna', { givenName: 'Anna', familyName: 'Bianchi', taxCode: 'BNCNNA10H52H501X' }],
      ['marco', { givenName: 'Marco', familyName: 'Esposito', taxCode: 'SPSMRC10B03F839Y' }],
    ] as const) {
      ids[key] = await created(
        s.secretary.post('/students', { ...student, birthDate: '2010-06-12' }),
      );
      await created(
        s.secretary.post('/enrollments', {
          studentId: ids[key],
          classGroupId: s.otherClassId,
          startsOn: '2026-09-15',
        }),
      );
    }
    tripId = await created(
      s.secretary.post('/field-trips', {
        schoolYearId: s.yearId,
        kind: 'study_trip',
        title: 'Viaggio d’istruzione a Napoli',
        destination: 'Napoli',
        startsOn: '2027-03-10',
        endsOn: '2027-03-12',
        classGroupIds: [s.otherClassId],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('issues acconto and saldo to every participant, then tells who paid what', async () => {
    const plan = {
      recipients: { kind: 'trip_participants' },
      purpose: 'trip',
      description: 'Viaggio d’istruzione a Napoli',
      fieldTripId: tripId,
      instalments: [
        { label: 'acconto', amountCents: 10000, dueOn: '2099-01-31' },
        { label: 'saldo', amountCents: 8000, dueOn: '2099-02-28' },
      ],
    };
    expect(error(await s.teacher.client.post('/payment-notices/instalments', plan))).toEqual([
      403,
      'role_required',
    ]);
    const issued = await dsga.post('/payment-notices/instalments', plan);
    expect(issued.statusCode).toBe(201);
    expect(issued.json().ids).toHaveLength(4);

    const before = (await dsga.get(`/field-trips/${tripId}/payments`)).json();
    const annaNotices = before.students.find(
      (x: { studentId: string }) => x.studentId === ids.anna,
    ).notices;
    expect(annaNotices.map((n: { description: string }) => n.description)).toEqual([
      'Viaggio d’istruzione a Napoli – acconto',
      'Viaggio d’istruzione a Napoli – saldo',
    ]);
    await created(dsga.post(`/payment-notices/${annaNotices[0].id}/simulate-payment`, {}));

    const after = (await dsga.get(`/field-trips/${tripId}/payments`)).json();
    const state = (id: string) =>
      after.students.find((x: { studentId: string }) => x.studentId === id).state;
    expect([state(ids.anna as string), state(ids.marco as string)]).toEqual(['partial', 'to_pay']);
    expect(after.summary).toMatchObject({ paidCents: 10000, outstandingCents: 26000 });
  });
});
