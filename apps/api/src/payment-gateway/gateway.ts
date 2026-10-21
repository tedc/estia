import type { AppConfig } from '../config';
import { DisabledPaymentGateway } from './disabled';
import { FakePaymentGateway } from './fake';
import type { PaymentGateway } from './payment-gateway';

export type { PaymentGateway } from './payment-gateway';

/** `fake` for development, `none` (payments off) otherwise: no real partner exists yet. */
export function createPaymentGateway(config: AppConfig): PaymentGateway {
  if (config.PAYMENTS_DRIVER === 'fake') return new FakePaymentGateway();
  return new DisabledPaymentGateway();
}
