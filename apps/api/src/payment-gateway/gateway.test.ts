import { describe, expect, it } from 'vitest';
import { FakePaymentGateway } from './fake';

const position = {
  reference: 'pay_test',
  schoolId: 'sch_a',
  debtor: { taxCode: 'RSSMRA85T10A562S', fullName: 'Mario Rossi' },
  description: 'Contributo volontario',
  amountCents: 5000,
  dueOn: '2026-11-30',
};

describe('FakePaymentGateway', () => {
  it('issues recognisable IUVs and notice codes', async () => {
    const gateway = new FakePaymentGateway();
    const opened = await gateway.open(position);
    expect(opened.iuv).toMatch(/^99\d{15}$/);
    expect(opened.noticeCode).toBe(`3${opened.iuv}`);
    expect(await gateway.state('sch_a', opened.iuv)).toEqual({ state: 'open' });
  });

  it('simulates a payment, then refuses to cancel it', async () => {
    const gateway = new FakePaymentGateway();
    const { iuv } = await gateway.open(position);
    const paidAt = new Date('2026-11-02T10:00:00Z');
    expect(await gateway.simulatePayment('sch_a', iuv, paidAt)).toEqual({
      state: 'paid',
      paidAt,
      paymentReference: `FAKE-${iuv}`,
    });
    await expect(gateway.cancel('sch_a', iuv)).rejects.toThrow(/already paid/);
  });

  it('does not pay a cancelled position', async () => {
    const gateway = new FakePaymentGateway();
    const { iuv } = await gateway.open(position);
    await gateway.cancel('sch_a', iuv);
    expect(await gateway.simulatePayment('sch_a', iuv, new Date())).toEqual({
      state: 'cancelled',
    });
  });
});
