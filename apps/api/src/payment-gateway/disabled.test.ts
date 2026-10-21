import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { DisabledPaymentGateway } from './disabled';
import { createPaymentGateway } from './gateway';

const MINIMAL = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/registro',
  AUTH_DATABASE_URL: 'postgres://a:p@localhost:5432/registro',
  AUTH_SECRET: 'x'.repeat(32),
};

describe('payments without a partner', () => {
  it('are off in production and answer 503', async () => {
    const gateway = createPaymentGateway(loadConfig({ ...MINIMAL, NODE_ENV: 'production' }));
    expect(gateway).toBeInstanceOf(DisabledPaymentGateway);
    await expect(gateway.state('sch_a', '99')).rejects.toMatchObject({
      status: 503,
      response: { error: { code: 'payments_unavailable' } },
    });
  });
});
