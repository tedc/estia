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

const DUE = '2099-06-30';

/** pagoPA notices with the fake partner: issued by the office, seen by the family, paid, cancelled. */
describe.skipIf(!HAS_TEST_DATABASE)('payment notices, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let annaMother: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const notice = (recipients: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    recipients,
    purpose: 'contribution',
    description: 'Contributo volontario per l’ampliamento dell’offerta formativa 2026/27',
    amountCents: 5000,
    dueOn: DUE,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    annaMother = await addMember(s, 'guardian', 'Mamma Bianchi');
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
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.anna,
        userId: annaMother.userId,
        relationship: 'mother',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is issued by the office only, and refuses a debtor without codice fiscale', async () => {
    const forGiulia = notice({ kind: 'student', studentId: s.studentId });
    expect(error(await s.teacher.client.post('/payment-notices', forGiulia))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.parent.client.post('/payment-notices', forGiulia))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await dsga.client.post('/payment-notices', forGiulia))).toEqual([
      422,
      'debtor_tax_code_missing',
    ]);
    // One student without codice fiscale stops the whole class: none is issued.
    expect(
      error(
        await dsga.client.post(
          '/payment-notices',
          notice({ kind: 'class', classGroupId: s.classId }),
        ),
      ),
    ).toEqual([422, 'debtor_tax_code_missing']);
    expect(
      error(
        await dsga.client.post(
          '/payment-notices',
          notice({ kind: 'student', studentId: ids.anna }, { dueOn: '2026-01-31' }),
        ),
      ),
    ).toEqual([422, 'due_date_past']);
  });

  it('creates one notice per student of a class, with a fake IUV, and tells the family', async () => {
    const response = await dsga.client.post(
      '/payment-notices',
      notice({ kind: 'class', classGroupId: s.otherClassId }),
    );
    expect(response.statusCode).toBe(201);
    const created: string[] = response.json().ids;
    expect(created).toHaveLength(2);
    const mine = (await annaMother.client.get('/me/notifications')).json();
    expect(
      mine.filter((n: { kind: string; studentId: string }) => n.kind === 'payment').length,
    ).toBeGreaterThan(0);
    expect(mine.every((n: { kind: string; studentId: string }) => n.studentId === ids.anna)).toBe(
      true,
    );
    const anna = (await annaMother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(anna).toHaveLength(1);
    expect(anna[0]).toMatchObject({
      studentName: 'Anna Bianchi',
      classGroupId: s.otherClassId,
      amountCents: 5000,
      status: 'to_pay',
      paidAt: null,
    });
    expect(anna[0].noticeCode).toMatch(/^399\d{15}$/);
    ids.annaNotice = anna[0].id;
    ids.marcoNotice = created.find((id) => id !== ids.annaNotice) as string;
  });

  it('shows a family only the notices of its own child', async () => {
    expect(error(await s.parent.client.get(`/students/${ids.anna}/payment-notices`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect((await s.parent.client.get(`/students/${s.studentId}/payment-notices`)).json()).toEqual(
      [],
    );
    expect(error(await s.teacher.client.get(`/students/${s.studentId}/payment-notices`))).toEqual([
      403,
      'payments_not_visible',
    ]);
    expect(
      error(await annaMother.client.get(`/classes/${s.otherClassId}/payment-notices`)),
    ).toEqual([403, 'role_required']);
  });

  it('records a simulated payment and shows the state of the class', async () => {
    // Paid now: a payment neither precedes its notice nor lies in the future.
    const paidAt = new Date().toISOString();
    const pay = (client: Client) =>
      client.post(`/payment-notices/${ids.annaNotice}/simulate-payment`, { paidAt });
    expect(error(await pay(annaMother.client))).toEqual([403, 'role_required']);
    expect(
      error(
        await dsga.client.post(`/payment-notices/${ids.annaNotice}/simulate-payment`, {
          paidAt: '2099-01-01T09:30:00Z',
        }),
      ),
    ).toEqual([422, 'paid_in_future']);
    const paid = await pay(dsga.client);
    expect(paid.statusCode).toBe(201);
    expect(paid.json()).toMatchObject({
      status: 'paid',
      paidAt,
    });
    expect(paid.json().paymentReference).toMatch(/^FAKE-99/);
    expect(error(await pay(dsga.client))).toEqual([422, 'notice_paid']);
    const [seen] = (await annaMother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(seen.status).toBe('paid');
    const state = (await s.secretary.get(`/classes/${s.otherClassId}/payment-notices`)).json();
    expect(state.summary).toEqual({
      counts: { to_pay: 1, paid: 1, expired: 0, cancelled: 0, refunded: 0 },
      outstandingCents: 5000,
      paidCents: 5000,
      refundedCents: 0,
    });
    expect(error(await s.teacher.client.get(`/classes/${s.otherClassId}/payment-notices`))).toEqual(
      [403, 'role_required'],
    );
  });

  it('is cancelled with a reason, also at the partner, never after the payment', async () => {
    const cancel = (id: string) =>
      dsga.client.post(`/payment-notices/${id}/cancel`, { reason: 'Emesso per errore' });
    expect(error(await cancel(ids.annaNotice as string))).toEqual([422, 'notice_paid']);
    await created(cancel(ids.marcoNotice as string));
    expect(error(await cancel(ids.marcoNotice as string))).toEqual([422, 'notice_cancelled']);
    expect(
      error(await dsga.client.post(`/payment-notices/${ids.marcoNotice}/simulate-payment`, {})),
    ).toEqual([422, 'notice_cancelled']);
    const refreshed = await dsga.client.post(`/payment-notices/${ids.marcoNotice}/refresh`, {});
    expect(refreshed.json()).toMatchObject({
      status: 'cancelled',
      cancellation: { reason: 'Emesso per errore' },
    });
  });

  it('is issued to the participants of a field trip', async () => {
    const tripId = await created(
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
    const forTrip = (extra: Record<string, unknown>) =>
      dsga.client.post(
        '/payment-notices',
        notice({ kind: 'trip_participants' }, { purpose: 'trip', amountCents: 18000, ...extra }),
      );
    expect(error(await forTrip({}))).toEqual([400, 'field_trip_required']);
    const response = await forTrip({ fieldTripId: tripId, description: 'Acconto viaggio Napoli' });
    expect(response.statusCode).toBe(201);
    expect(response.json().ids).toHaveLength(2);
    const anna = (await annaMother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(
      anna.find((n: { fieldTripId: string | null }) => n.fieldTripId === tripId),
    ).toMatchObject({ purpose: 'trip', amountCents: 18000, status: 'to_pay' });
  });

  // TEST-1: who must be refused.
  it('keeps cancelling and refreshing to the office, the notices away from an excluded guardian', async () => {
    for (const client of [s.teacher.client, annaMother.client]) {
      expect(
        error(
          await client.post(`/payment-notices/${ids.annaNotice}/cancel`, {
            reason: 'Emesso per errore',
          }),
        ),
      ).toEqual([403, 'role_required']);
      expect(error(await client.post(`/payment-notices/${ids.annaNotice}/refresh`, {}))).toEqual([
        403,
        'role_required',
      ]);
    }
    const excluded = await addMember(s, 'guardian', 'Papà Bianchi');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: ids.anna,
        userId: excluded.userId,
        relationship: 'father',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    expect(error(await excluded.client.get(`/students/${ids.anna}/payment-notices`))).toEqual([
      403,
      'not_your_student',
    ]);
  });
});
