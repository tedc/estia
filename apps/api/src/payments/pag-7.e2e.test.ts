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

// TASK PAG-7: togli lo skip e fallo passare.
// A payment in instalments (acconto e saldo) for the participants of a trip: one notice per
// instalment and student, each with its own due date; and the state of the payments of that trip,
// student by student (due, paid, what is missing). Money: review with /rivedi.
describe.skip('instalments and state by trip (PAG-7)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let mother: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    mother = await addMember(s, 'guardian', 'Mamma Bianchi');
    ids.anna = await created(
      s.secretary.post('/students', {
        givenName: 'Anna',
        familyName: 'Bianchi',
        taxCode: 'BNCNNA10H52H501X',
        birthDate: '2010-06-12',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.anna,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.anna,
        userId: mother.userId,
        relationship: 'mother',
      }),
    );
    const issued = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'student', studentId: ids.anna },
      purpose: 'contribution',
      description: 'Contributo volontario 2026/27',
      amountCents: 5000,
      dueOn: '2099-06-30',
    });
    ids.notice = issued.json().ids[0];
  });

  afterAll(async () => {
    await h?.close();
  });

  it('issues two instalments to the participants and shows the state of the trip', async () => {
    const trip = await created(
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
    const issued = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'trip_participants' },
      purpose: 'trip',
      fieldTripId: trip,
      description: 'Viaggio a Napoli',
      amountCents: 30000,
      dueOn: '2099-03-01',
      instalments: [
        { label: 'Acconto', amountCents: 10000, dueOn: '2099-01-15' },
        { label: 'Saldo', amountCents: 20000, dueOn: '2099-03-01' },
      ],
    });
    expect(issued.statusCode).toBe(201);
    // One participant (Anna), two instalments.
    expect(issued.json().ids).toHaveLength(2);
    expect(
      error(
        await dsga.client.post('/payment-notices', {
          recipients: { kind: 'trip_participants' },
          purpose: 'trip',
          fieldTripId: trip,
          description: 'Viaggio a Napoli',
          amountCents: 30000,
          dueOn: '2099-03-01',
          instalments: [{ label: 'Acconto', amountCents: 5000, dueOn: '2099-01-15' }],
        }),
      ),
    ).toEqual([400, 'instalments_do_not_add_up']);
    const [first] = issued.json().ids;
    await created(
      dsga.client.post(`/payment-notices/${first}/simulate-payment`, {
        paidAt: new Date().toISOString(),
      }),
    );
    expect(error(await s.teacher.client.get(`/field-trips/${trip}/payments`))).toEqual([
      403,
      'role_required',
    ]);
    const state = (await s.secretary.get(`/field-trips/${trip}/payments`)).json();
    expect(state.students).toEqual([
      expect.objectContaining({
        studentId: ids.anna,
        dueCents: 30000,
        paidCents: 10000,
        status: 'partially_paid',
      }),
    ]);
  });
});
