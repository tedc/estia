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

// A paid notice can be refunded (the money goes back to the payer outside pagoPA, by bank
// transfer): recorded by the DSGA with reason, author and date, once, only on a paid notice. An act:
// the notice stays paid in its history, with the refund beside it. Whether part of the amount may
// be given back and whether the transfer reference is required are choices of the school
// (`/school/refund-settings`, the regulation of the contributions).
describe.skipIf(!HAS_TEST_DATABASE)('refund of a paid notice (PAG-6)', () => {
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
    const second = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'student', studentId: ids.anna },
      purpose: 'trip',
      description: 'Viaggio a Vienna',
      amountCents: 30000,
      dueOn: '2099-06-30',
    });
    ids.trip = second.json().ids[0];
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refunds a paid notice once, with reason and author', async () => {
    const refund = (client: Client) =>
      client.post(`/payment-notices/${ids.notice}/refund`, {
        reason: 'Viaggio annullato dalla scuola',
        refundedOn: new Date().toISOString().slice(0, 10),
      });
    expect(error(await refund(dsga.client))).toEqual([422, 'notice_not_paid']);
    await created(
      dsga.client.post(`/payment-notices/${ids.notice}/simulate-payment`, {
        paidAt: new Date().toISOString(),
      }),
    );
    expect(error(await refund(s.teacher.client))).toEqual([403, 'role_required']);
    expect(error(await refund(mother.client))).toEqual([403, 'role_required']);
    await created(refund(dsga.client));
    expect(error(await refund(dsga.client))).toEqual([422, 'notice_refunded']);
    const [seen] = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(seen).toMatchObject({
      status: 'refunded',
      refund: {
        reason: 'Viaggio annullato dalla scuola',
        refundedBy: dsga.userId,
        amountCents: 5000,
        reference: null,
      },
    });
    expect(seen.paidAt).not.toBeNull();
    expect(
      error(await dsga.client.post(`/payment-notices/${ids.notice}/cancel`, { reason: 'Errore' })),
    ).toEqual([422, 'notice_paid']);
    const state = (await dsga.client.get(`/classes/${s.otherClassId}/payment-notices`)).json();
    expect(state.summary).toMatchObject({ refundedCents: 5000 });
    expect(state.summary.counts).toMatchObject({ refunded: 1 });
  });

  it('follows the school on partial refunds and the transfer reference', async () => {
    const path = '/school/refund-settings';
    expect((await dsga.client.get(path)).json()).toEqual({
      partialAllowed: true,
      transferReferenceRequired: false,
    });
    const strict = { partialAllowed: false, transferReferenceRequired: true };
    expect(error(await dsga.client.post(path, strict))).toEqual([403, 'role_required']);
    const principal = await addMember(s, 'principal', 'Dirigente');
    await created(principal.client.post(path, strict));
    await created(
      dsga.client.post(`/payment-notices/${ids.trip}/simulate-payment`, {
        paidAt: new Date().toISOString(),
      }),
    );
    const today = new Date().toISOString().slice(0, 10);
    const refund = (body: Record<string, unknown>) =>
      dsga.client.post(`/payment-notices/${ids.trip}/refund`, {
        reason: 'Quota non dovuta',
        refundedOn: today,
        ...body,
      });
    expect(error(await refund({ amountCents: 30001 }))).toEqual([422, 'refund_amount_too_high']);
    expect(error(await refund({ amountCents: 10000 }))).toEqual([
      422,
      'partial_refund_not_allowed',
    ]);
    expect(error(await refund({}))).toEqual([422, 'transfer_reference_required']);
    expect(error(await refund({ refundedOn: '2099-01-01', reference: 'TRN1' }))).toEqual([
      422,
      'refund_in_future',
    ]);
    await created(principal.client.post(path, { ...strict, partialAllowed: true }));
    await created(refund({ amountCents: 20000, reference: 'TRN-0001' }));
    const notices = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(notices.find((n: { id: string }) => n.id === ids.trip)).toMatchObject({
      status: 'refunded',
      amountCents: 30000,
      refund: { amountCents: 20000, reference: 'TRN-0001' },
    });
  });
});
