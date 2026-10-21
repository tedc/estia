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

// TASK PAG-6: togli lo skip e fallo passare.
// A paid notice can be refunded (the money goes back to the payer outside pagoPA, by bank
// transfer): recorded by the DSGA with reason, author and date, once, only on a paid notice. An act:
// the notice stays paid in its history, with the refund beside it. Money: review with /rivedi.
describe.skip('refund of a paid notice (PAG-6)', () => {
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
      refund: { reason: 'Viaggio annullato dalla scuola', refundedBy: dsga.userId },
    });
  });
});
