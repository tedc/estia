import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { PAYMENT_GATEWAY } from '../common/tokens';
import type { FakePaymentGateway } from '../payment-gateway/fake';

const SECRET = 'segreto-di-prova-per-le-callback-0123456789';
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex');
// TASK PAG-4: togli lo skip e fallo passare.
// The partner tells the registro that a notice was paid: a public route, without session, signed
// with HMAC-SHA256 of the raw body (header `x-registro-signature`, secret in the new configuration
// variable PAYMENTS_CALLBACK_SECRET, validated at start-up). A wrong signature gets 401; the same
// callback twice changes nothing (idempotent). The real format follows the partner chosen in PAG-1.
describe.skip('payment outcome notified by the partner (PAG-4)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let mother: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness({ env: { PAYMENTS_CALLBACK_SECRET: SECRET } });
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

  const callback = (body: object, signature?: string) => {
    const raw = JSON.stringify(body);
    return h.app.inject({
      method: 'POST',
      url: '/public/payments/callback',
      headers: {
        'content-type': 'application/json',
        'x-registro-signature': signature ?? sign(raw),
      },
      payload: raw,
    });
  };

  it('marks the notice paid on a signed callback, and refuses a wrong signature', async () => {
    const gateway: FakePaymentGateway = h.app.get(PAYMENT_GATEWAY);
    const [notice] = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    const iuv = notice.noticeCode.slice(1);
    const paidAt = new Date().toISOString();
    const body = { schoolId: s.schoolId, iuv, paidAt, paymentReference: 'PSP-0001' };
    expect((await callback(body, 'f'.repeat(64))).statusCode).toBe(401);
    expect((await callback({ ...body, iuv: '99000000000000000' })).statusCode).toBe(404);
    const first = await callback(body);
    expect(first.statusCode).toBe(200);
    const [seen] = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(seen).toMatchObject({ status: 'paid', paidAt });
    // Delivered again by the partner: nothing changes.
    expect((await callback(body)).statusCode).toBe(200);
    expect(gateway.name).toBe('fake');
  });
});
