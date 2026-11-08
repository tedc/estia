import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import {
  createPreservationGateway,
  FakePreservationGateway,
  NoPreservationGateway,
} from './preservation-gateway';

const MINIMAL = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/registro',
  AUTH_DATABASE_URL: 'postgres://a:p@localhost:5432/registro',
  AUTH_SECRET: 'x'.repeat(32),
};

const pkg = {
  reference: 'pcs_test',
  schoolId: 'sch_a',
  date: '2026-11-06',
  filename: 'registro-protocollo-2026-11-06.csv',
  content: Buffer.from('Numero\r\n'),
  sha256: 'a'.repeat(64),
};

describe('the conservatore of the daily register', () => {
  it('fake: accepts a package with a recognisable id, or refuses it when asked', async () => {
    const gateway = new FakePreservationGateway();
    const accepted = await gateway.send(pkg);
    expect(accepted).toEqual({ accepted: true, packageId: expect.stringMatching(/^FAKE-/) });
    expect(gateway.received).toHaveLength(1);
    expect(await gateway.send(pkg, { simulateRefusal: true })).toEqual({
      accepted: false,
      reason: expect.any(String),
    });
  });

  it('none in production: nothing is sent, the office records its own deliveries', async () => {
    const gateway = createPreservationGateway(loadConfig({ ...MINIMAL, NODE_ENV: 'production' }));
    expect(gateway).toBeInstanceOf(NoPreservationGateway);
    expect(gateway.available).toBe(false);
    expect((await gateway.send(pkg)).accepted).toBe(false);
    expect(createPreservationGateway(loadConfig(MINIMAL))).toBeInstanceOf(FakePreservationGateway);
  });
});
