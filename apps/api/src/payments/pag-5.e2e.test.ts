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
import { PAYMENT_GATEWAY } from '../common/tokens';
import type { FakePaymentGateway } from '../payment-gateway/fake';

// TASK PAG-5: togli lo skip e fallo passare.
// A reconciliation (run by the worker every night, and on demand by the DSGA) reads the state of
// every open notice at the partner and updates it, and cancels at the partner the open positions
// that have no notice in the registro (left by a transaction that failed after `open`). It needs
// a way to list the open positions of a school at the partner: add it to `PaymentGateway`.
describe.skip('periodic reconciliation and orphan positions (PAG-5)', () => {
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

  it('updates the open notices and cancels the orphan positions at the partner', async () => {
    const gateway: FakePaymentGateway = h.app.get(PAYMENT_GATEWAY);
    const [notice] = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    const iuv = notice.noticeCode.slice(1);
    // Paid at the partner, not yet known by the registro.
    await gateway.simulatePayment(s.schoolId, iuv, new Date());
    // A position opened by a transaction that then failed: no notice points at it.
    const orphan = await gateway.open({
      reference: 'pay_orphan',
      schoolId: s.schoolId,
      debtor: { taxCode: 'BNCNNA10H52H501X', fullName: 'Anna Bianchi' },
      description: 'Posizione orfana',
      amountCents: 100,
      dueOn: '2099-06-30',
    });
    expect(error(await s.teacher.client.post('/payment-notices/reconcile', {}))).toEqual([
      403,
      'role_required',
    ]);
    const report = (await dsga.client.post('/payment-notices/reconcile', {})).json();
    expect(report).toMatchObject({ checked: 1, updated: 1, orphansCancelled: 1 });
    const [seen] = (await mother.client.get(`/students/${ids.anna}/payment-notices`)).json();
    expect(seen.status).toBe('paid');
    expect(await gateway.state(s.schoolId, orphan.iuv)).toEqual({ state: 'cancelled' });
  });
});
