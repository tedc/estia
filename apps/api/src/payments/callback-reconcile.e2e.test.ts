import { paymentCallbackSignature } from '@registro/domain';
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
import { PAYMENT_GATEWAY } from '../common/tokens';
import type { FakePaymentGateway } from '../payment-gateway/fake';

const SECRET = 'segreto-condiviso-con-il-partner-di-prova';

/** The partner's signed callback, and the periodic reconciliation with orphan positions. */
describe.skipIf(!HAS_TEST_DATABASE)('payment callback and reconciliation', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: Client;
  let gateway: FakePaymentGateway;
  const ids: Record<string, string> = {};
  const issue = async (studentId: string) =>
    (
      await dsga.post('/payment-notices', {
        recipients: { kind: 'student', studentId },
        purpose: 'contribution',
        description: 'Contributo volontario 2026/27',
        amountCents: 5000,
        dueOn: '2099-06-30',
      })
    ).json().ids[0] as string;
  const noticeOf = async (studentId: string, id: string) =>
    (await dsga.get(`/students/${studentId}/payment-notices`))
      .json()
      .find((n: { id: string }) => n.id === id);

  beforeAll(async () => {
    h = await startHarness({ env: { PAYMENTS_CALLBACK_SECRET: SECRET } });
    s = await setUpSchool(h);
    gateway = h.app.get<FakePaymentGateway>(PAYMENT_GATEWAY);
    dsga = (await addMember(s, 'dsga', 'DSGA Ferri')).client;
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
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records a payment from a signed callback, and refuses a wrong signature', async () => {
    const id = await issue(ids.anna as string);
    const { iuv } = await noticeOf(ids.anna as string, id);
    const body = {
      schoolId: s.schoolId,
      iuv,
      paidAt: '2026-10-21T09:30:00.000Z',
      paymentReference: 'RICEVUTA-0001',
    };
    const post = (signature: string) =>
      h.app.inject({
        method: 'POST',
        url: '/payments/callback',
        headers: { 'content-type': 'application/json', 'x-signature': signature },
        payload: body,
      });
    expect(error(await post('00'.repeat(32)))).toEqual([401, 'invalid_signature']);
    expect((await noticeOf(ids.anna as string, id)).paidAt).toBeNull();
    const ok = await post(paymentCallbackSignature(SECRET, body));
    expect(ok.statusCode).toBe(200);
    expect(await noticeOf(ids.anna as string, id)).toMatchObject({
      status: 'paid',
      paidAt: '2026-10-21T09:30:00.000Z',
    });
    // The partner may repeat it: nothing changes.
    expect((await post(paymentCallbackSignature(SECRET, body))).statusCode).toBe(200);
  });

  it('reconciles open notices and cancels the orphan positions at the partner', async () => {
    const id = await issue(ids.anna as string);
    const { iuv } = await noticeOf(ids.anna as string, id);
    await gateway.simulatePayment(s.schoolId, iuv, new Date('2026-10-20T08:00:00Z'));
    // A position opened at the partner by a request whose transaction then failed.
    const orphan = await gateway.open({
      reference: 'pay_FALLITA0000000000000000',
      schoolId: s.schoolId,
      debtor: { taxCode: 'BNCNNA10H52H501X', fullName: 'Anna Bianchi' },
      description: 'Contributo',
      amountCents: 5000,
      dueOn: '2099-06-30',
    });
    expect(error(await s.teacher.client.post('/payment-notices/reconcile', {}))).toEqual([
      403,
      'role_required',
    ]);
    const result = (await dsga.post('/payment-notices/reconcile', {})).json();
    expect(result).toMatchObject({ paid: 1, orphansCancelled: 1 });
    expect((await noticeOf(ids.anna as string, id)).status).toBe('paid');
    expect(await gateway.state(s.schoolId, orphan.iuv)).toEqual({ state: 'cancelled' });
  });
});
