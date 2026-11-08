import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

/** The registro and the payment partner agree, also when a write fails halfway. */
describe.skipIf(!HAS_TEST_DATABASE)('payment notices and the partner', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  let gateway: FakePaymentGateway;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    gateway = h.app.get(PAYMENT_GATEWAY);
    for (const student of [
      { givenName: 'Anna', familyName: 'Bianchi', taxCode: 'BNCNNA10H52H501X' },
      { givenName: 'Marco', familyName: 'Esposito', taxCode: 'SPSMRC10B03F839Y' },
    ]) {
      const id = await created(
        s.secretary.post('/students', { ...student, birthDate: '2010-06-12' }),
      );
      await created(
        s.secretary.post('/enrollments', {
          studentId: id,
          classGroupId: s.otherClassId,
          startsOn: '2026-09-15',
        }),
      );
    }
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    await h?.close();
  });

  it('cancels at the partner the positions of notices that were never written', async () => {
    // The partner hands out the same IUV twice: the second notice breaks a database rule.
    const open = gateway.open.bind(gateway);
    let first: string | undefined;
    vi.spyOn(gateway, 'open').mockImplementation(async (position) => {
      const opened = await open(position);
      first ??= opened.iuv;
      return { ...opened, iuv: first, noticeCode: opened.noticeCode };
    });
    const response = await dsga.client.post('/payment-notices', {
      recipients: { kind: 'class', classGroupId: s.otherClassId },
      purpose: 'contribution',
      description: 'Contributo di prova',
      amountCents: 1000,
      dueOn: '2099-06-30',
    });
    expect(error(response)[0]).toBe(409);
    vi.restoreAllMocks();
    expect((await gateway.state(s.schoolId, first as string)).state).toBe('cancelled');
    const state = (await dsga.client.get(`/classes/${s.otherClassId}/payment-notices`)).json();
    expect(state.summary.counts).toEqual({
      to_pay: 0,
      paid: 0,
      expired: 0,
      cancelled: 0,
      refunded: 0,
    });
  });
});
