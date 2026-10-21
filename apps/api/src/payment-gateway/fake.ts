import { randomInt } from 'node:crypto';
import { iuvWithCheckDigits, noticeCodeOf } from '@registro/domain';
import type {
  DebtPosition,
  OpenedPosition,
  PaymentGateway,
  PositionState,
} from './payment-gateway';

/**
 * Segregation code of the fake positions: every fake IUV starts with 99 and every fake notice
 * code with 399, so they are recognisable at a glance and never mistaken for real ones.
 */
export const FAKE_SEGREGATION_CODE = '99';

/**
 * Development and tests: positions kept in memory, payments simulated on request
 * (`POST /payment-notices/:id/simulate-payment`, available only with this driver). After a
 * restart an unknown position reads as open.
 */
export class FakePaymentGateway implements PaymentGateway {
  readonly name = 'fake';
  private readonly positions = new Map<string, PositionState>();
  private readonly references = new Map<string, string>();

  async open(position: DebtPosition): Promise<OpenedPosition> {
    const base = String(randomInt(0, 10 ** 13)).padStart(13, '0');
    const iuv = iuvWithCheckDigits(FAKE_SEGREGATION_CODE, base) as string;
    this.positions.set(this.key(position.schoolId, iuv), { state: 'open' });
    this.references.set(this.key(position.schoolId, iuv), position.reference);
    return { iuv, noticeCode: noticeCodeOf(iuv) };
  }

  async cancel(schoolId: string, iuv: string): Promise<void> {
    const current = await this.state(schoolId, iuv);
    if (current.state === 'paid') throw new Error('fake gateway: position already paid');
    this.positions.set(this.key(schoolId, iuv), { state: 'cancelled' });
  }

  async state(schoolId: string, iuv: string): Promise<PositionState> {
    return this.positions.get(this.key(schoolId, iuv)) ?? { state: 'open' };
  }

  async openPositions(schoolId: string): Promise<{ iuv: string; reference: string }[]> {
    const prefix = `${schoolId}/`;
    return [...this.positions.entries()]
      .filter(([key, state]) => key.startsWith(prefix) && state.state === 'open')
      .map(([key]) => ({
        iuv: key.slice(prefix.length),
        reference: this.references.get(key) ?? '',
      }));
  }

  /** What a payer's payment would do at the partner. A cancelled position is not paid. */
  async simulatePayment(schoolId: string, iuv: string, paidAt: Date): Promise<PositionState> {
    const current = await this.state(schoolId, iuv);
    if (current.state !== 'open') return current;
    const paid: PositionState = { state: 'paid', paidAt, paymentReference: `FAKE-${iuv}` };
    this.positions.set(this.key(schoolId, iuv), paid);
    return paid;
  }

  private key(schoolId: string, iuv: string): string {
    return `${schoolId}/${iuv}`;
  }
}
