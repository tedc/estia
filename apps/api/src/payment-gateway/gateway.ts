import type { AppConfig } from '../config';
import { FakePaymentGateway } from './fake';
import type { PaymentGateway } from './payment-gateway';

export type { PaymentGateway } from './payment-gateway';

/** Only the fake driver exists: `loadConfig` refuses any other value of PAYMENTS_DRIVER. */
export function createPaymentGateway(config: AppConfig): PaymentGateway {
  if (config.PAYMENTS_DRIVER !== 'fake')
    throw new Error(`no payment driver ${config.PAYMENTS_DRIVER} (docs/gaps.md)`);
  return new FakePaymentGateway();
}
