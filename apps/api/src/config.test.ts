import { describe, expect, it } from 'vitest';
import { MINIMAL_ENV, PRODUCTION_ENV } from '../test/config';
import { loadConfig } from './config';
import { generateVapidKeys } from './worker/web-push';

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig(MINIMAL_ENV);
    expect(config.PORT).toBe(3001);
    expect(config.WEB_ORIGIN).toBe('http://localhost:3000');
  });

  it('lists every problem at once', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/DATABASE_URL[\s\S]*AUTH_SECRET[\s\S]*PORT/);
  });

  it('never runs the fake payment partner in production', () => {
    expect(loadConfig(MINIMAL_ENV).PAYMENTS_DRIVER).toBe('fake');
    expect(loadConfig(PRODUCTION_ENV).PAYMENTS_DRIVER).toBe('none');
    expect(() => loadConfig({ ...PRODUCTION_ENV, PAYMENTS_DRIVER: 'fake' })).toThrow(
      /PAYMENTS_DRIVER: the fake payment driver is for development only/,
    );
    expect(() => loadConfig({ ...MINIMAL_ENV, PAYMENTS_DRIVER: 'nexi' })).toThrow(
      /PAYMENTS_DRIVER/,
    );
  });

  it('never runs the fake conservatore in production', () => {
    expect(loadConfig(MINIMAL_ENV).PRESERVATION_DRIVER).toBe('fake');
    expect(loadConfig(PRODUCTION_ENV).PRESERVATION_DRIVER).toBe('none');
    expect(() => loadConfig({ ...PRODUCTION_ENV, PRESERVATION_DRIVER: 'fake' })).toThrow(
      /PRESERVATION_DRIVER: the fake preservation driver is for development only/,
    );
    expect(() => loadConfig({ ...MINIMAL_ENV, PRESERVATION_DRIVER: 'parer' })).toThrow(
      /PRESERVATION_DRIVER/,
    );
  });

  it('refuses a short secret', () => {
    expect(() => loadConfig({ ...MINIMAL_ENV, AUTH_SECRET: 'corto' })).toThrow(/AUTH_SECRET/);
  });

  it('refuses a half-configured SPID provider', () => {
    expect(() => loadConfig({ ...MINIMAL_ENV, SPID_OIDC_CLIENT_ID: 'registro' })).toThrow(
      /SPID: set all of/,
    );
  });

  it('treats empty values as not set', () => {
    const config = loadConfig({
      ...MINIMAL_ENV,
      SPID_OIDC_DISCOVERY_URL: '',
      SPID_OIDC_CLIENT_ID: '',
      PORT: '',
    });
    expect(config.SPID_OIDC_DISCOVERY_URL).toBeUndefined();
    expect(config.PORT).toBe(3001);
  });

  it('accepts SPID and CIE fully configured', () => {
    const config = loadConfig({
      ...MINIMAL_ENV,
      SPID_OIDC_DISCOVERY_URL: 'https://proxy.example.test/.well-known/openid-configuration',
      SPID_OIDC_CLIENT_ID: 'registro',
      SPID_OIDC_CLIENT_SECRET: 'secret',
    });
    expect(config.SPID_OIDC_CLIENT_ID).toBe('registro');
  });

  it('uses the fake payment driver and refuses one that does not exist yet', () => {
    expect(loadConfig(MINIMAL_ENV).PAYMENTS_DRIVER).toBe('fake');
    expect(() => loadConfig({ ...MINIMAL_ENV, PAYMENTS_DRIVER: 'pagoinrete' })).toThrow(
      /PAYMENTS_DRIVER: no payment driver "pagoinrete" yet/,
    );
  });

  it('wants every S3 setting with the S3 driver', () => {
    expect(() =>
      loadConfig({ ...MINIMAL_ENV, STORAGE_DRIVER: 's3', S3_BUCKET: 'registro' }),
    ).toThrow(/S3_ENDPOINT[\s\S]*S3_REGION[\s\S]*S3_ACCESS_KEY_ID[\s\S]*S3_SECRET_ACCESS_KEY/);
    expect(loadConfig(MINIMAL_ENV)).toMatchObject({
      STORAGE_DRIVER: 'local',
      ATTACHMENT_MAX_BYTES: 10485760,
    });
  });

  it('wants a whole VAPID pair that matches, or none (NOT-3)', () => {
    const keys = generateVapidKeys();
    const vapid = {
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
      VAPID_SUBJECT: 'mailto:registro@scuola.example',
    };
    expect(loadConfig({ ...MINIMAL_ENV, ...vapid })).toMatchObject(vapid);
    expect(loadConfig(MINIMAL_ENV).PUSH_SERVICE_HOSTS).toContain('fcm.googleapis.com');
    expect(
      loadConfig({ ...MINIMAL_ENV, PUSH_SERVICE_HOSTS: 'push.example, fcm.googleapis.com' })
        .PUSH_SERVICE_HOSTS,
    ).toEqual(['push.example', 'fcm.googleapis.com']);
    expect(() => loadConfig({ ...MINIMAL_ENV, VAPID_PUBLIC_KEY: keys.publicKey })).toThrow(
      /VAPID: set all of/,
    );
    expect(() =>
      loadConfig({ ...MINIMAL_ENV, ...vapid, VAPID_PRIVATE_KEY: generateVapidKeys().privateKey }),
    ).toThrow(/VAPID_PRIVATE_KEY: not the private key/);
    expect(() => loadConfig({ ...MINIMAL_ENV, ...vapid, VAPID_SUBJECT: 'scuola' })).toThrow(
      /VAPID_SUBJECT/,
    );
  });

  it('starts in production with the least it needs', () => {
    const config = loadConfig(PRODUCTION_ENV);
    expect(config).toMatchObject({ VIRUS_SCANNER: 'clamd', PEC_DRIVER: 'none' });
    expect(config.HEALTH_DETAILS).toBe(false);
    expect(loadConfig(MINIMAL_ENV)).toMatchObject({
      VIRUS_SCANNER: 'test-signature',
      PEC_DRIVER: 'fake',
      HEALTH_DETAILS: true,
      DOCS_PUBLIC: true,
    });
  });

  it('refuses in production every value only good for development, all at once (SEC-17)', () => {
    const { VIRUS_SCANNER: _v, PUBLIC_API_URL: _p, ...rest } = PRODUCTION_ENV;
    let message = '';
    try {
      loadConfig({
        ...rest,
        AUTH_SECRET: 'cambia-questo-segreto-con-32-caratteri-casuali',
        WEB_ORIGIN: 'http://registro.scuola.example.test',
        PEC_DRIVER: 'fake',
        STORAGE_DRIVER: 's3',
        S3_ENDPOINT: 'http://minio.example.test',
        S3_REGION: 'eu-south-1',
        S3_BUCKET: 'registro',
        S3_ACCESS_KEY_ID: 'id',
        S3_SECRET_ACCESS_KEY: 'secret',
      });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/VIRUS_SCANNER: with NODE_ENV=production the antivirus is clamd/);
    expect(message).toMatch(/PEC_DRIVER: the fake PEC driver is for development only/);
    expect(message).toMatch(/PUBLIC_API_URL: required with NODE_ENV=production/);
    expect(message).toMatch(/WEB_ORIGIN: https:\/\//);
    expect(message).toMatch(/S3_ENDPOINT: https:\/\//);
    expect(message).toMatch(/AUTH_SECRET: a public secret/);
  });

  it('accepts no antivirus in production only with the written waiver', () => {
    expect(() => loadConfig({ ...PRODUCTION_ENV, VIRUS_SCANNER: 'test-signature' })).toThrow(
      /VIRUS_SCANNER/,
    );
    expect(() => loadConfig({ ...PRODUCTION_ENV, VIRUS_SCANNER: 'none' })).toThrow(
      /VIRUS_SCANNER_WAIVED=true/,
    );
    expect(
      loadConfig({ ...PRODUCTION_ENV, VIRUS_SCANNER: 'none', VIRUS_SCANNER_WAIVED: 'true' })
        .VIRUS_SCANNER,
    ).toBe('none');
  });

  it('refuses the test secrets in production', () => {
    for (const AUTH_SECRET of ['x'.repeat(32), 'test-secret-test-secret-test-secret-123'])
      expect(() => loadConfig({ ...PRODUCTION_ENV, AUTH_SECRET })).toThrow(/AUTH_SECRET/);
  });

  it('reads which proxies to trust: none, hops, or addresses (SEC-3)', () => {
    const trust = (TRUST_PROXY: string) => loadConfig({ ...MINIMAL_ENV, TRUST_PROXY }).TRUST_PROXY;
    expect(loadConfig(MINIMAL_ENV).TRUST_PROXY).toBe(false);
    expect(trust('false')).toBe(false);
    // `true` used to trust every hop, the leftmost address written by the client included.
    expect(trust('true')).toBe(1);
    expect(trust('2')).toBe(2);
    expect(trust('10.0.0.5, 172.18.0.0/16, fd00::/8')).toEqual([
      '10.0.0.5',
      '172.18.0.0/16',
      'fd00::/8',
    ]);
    expect(() => trust('traefik')).toThrow(/TRUST_PROXY/);
  });

  it('can close /docs and the health details', () => {
    expect(loadConfig({ ...MINIMAL_ENV, DOCS_PUBLIC: 'false' }).DOCS_PUBLIC).toBe(false);
    expect(loadConfig({ ...PRODUCTION_ENV, HEALTH_DETAILS: 'true' }).HEALTH_DETAILS).toBe(true);
  });
});
