import { describe, expect, it } from 'vitest';
import { PRODUCTION_ENV } from '../../test/config';
import { loadConfig } from '../config';
import { DisabledPaymentGateway } from './disabled';
import { createPaymentGateway } from './gateway';

describe('payments without a partner', () => {
  it('are off in production and answer 503', async () => {
    const gateway = createPaymentGateway(loadConfig(PRODUCTION_ENV));
    expect(gateway).toBeInstanceOf(DisabledPaymentGateway);
    await expect(gateway.state('sch_a', '99')).rejects.toMatchObject({
      status: 503,
      response: { error: { code: 'payments_unavailable' } },
    });
  });
});
