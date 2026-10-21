import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../common/api-errors';
import type { PaymentGateway } from './payment-gateway';

const unavailable = () =>
  new ApiError(
    HttpStatus.SERVICE_UNAVAILABLE,
    'payments_unavailable',
    'I pagamenti pagoPA non sono attivi: manca il collegamento a un partner tecnologico.',
  );

/** No payment partner (`PAYMENTS_DRIVER=none`): every call to the partner answers 503. */
export class DisabledPaymentGateway implements PaymentGateway {
  readonly name = 'none';

  async open(): Promise<never> {
    throw unavailable();
  }

  async cancel(): Promise<never> {
    throw unavailable();
  }

  async state(): Promise<never> {
    throw unavailable();
  }

  async openPositions(): Promise<never> {
    throw unavailable();
  }
}
