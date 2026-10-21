import { describe, expect, it } from 'vitest';
import { gatewayContract } from './contract';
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

describe('the contract of a driver, on the fake one', () => {
  gatewayContract(() => new FakePaymentGateway());
});

// TASK PAG-2: write the driver of the chosen partner (PAG-1) and a fake server of its API, then
// remove the skip and make this pass, `realPartner` included.
describe.skip('the contract of a driver, on the partner one (PAG-2)', () => {
  gatewayContract(
    () => {
      throw new Error('no partner driver yet');
    },
    { realPartner: true },
  );
});
