import { expect, it } from 'vitest';
import type { DebtPosition, PaymentGateway } from './payment-gateway';

/** An invented debt position: never a real tax code. */
export function testPosition(reference: string): DebtPosition {
  return {
    reference,
    schoolId: 'sch_a',
    debtor: { taxCode: 'RSSMRA85T10A562S', fullName: 'Mario Rossi' },
    description: 'Contributo volontario',
    amountCents: 5000,
    dueOn: '2026-11-30',
  };
}

/**
 * What every `PaymentGateway` driver must do, whatever the partner (PAG-2): call it inside a
 * `describe` with a factory. `realPartner` adds what only a real partner can promise: the
 * reference as idempotency key, so a retried `open` after a lost answer does not open a second
 * position the family would see.
 */
export function gatewayContract(
  make: () => PaymentGateway | Promise<PaymentGateway>,
  options: { realPartner?: boolean } = {},
): void {
  it('opens a position with a valid IUV and an 18-digit notice code, open until paid', async () => {
    const gateway = await make();
    const opened = await gateway.open(testPosition('pay_contract_open'));
    expect(opened.iuv).toMatch(/^\d{15,17}$/);
    expect(opened.noticeCode).toMatch(/^\d{18}$/);
    expect(await gateway.state('sch_a', opened.iuv)).toEqual({ state: 'open' });
  });

  it('cancels an open position, and cancelling again is not an error', async () => {
    const gateway = await make();
    const { iuv } = await gateway.open(testPosition('pay_contract_cancel'));
    await gateway.cancel('sch_a', iuv);
    // The compensation after a failed transaction may run twice (PaymentsService.create).
    await gateway.cancel('sch_a', iuv);
    expect(await gateway.state('sch_a', iuv)).toEqual({ state: 'cancelled' });
  });

  if (options.realPartner)
    it('opens one position per reference, even when asked twice', async () => {
      const gateway = await make();
      const first = await gateway.open(testPosition('pay_contract_twice'));
      const second = await gateway.open(testPosition('pay_contract_twice'));
      expect(second).toEqual(first);
    });
}
