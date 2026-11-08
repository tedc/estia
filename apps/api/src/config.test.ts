import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';
import { generateVapidKeys } from './worker/web-push';

const MINIMAL = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/registro',
  AUTH_DATABASE_URL: 'postgres://a:p@localhost:5432/registro',
  AUTH_SECRET: 'x'.repeat(32),
};

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig(MINIMAL);
    expect(config.PORT).toBe(3001);
    expect(config.WEB_ORIGIN).toBe('http://localhost:3000');
  });

  it('lists every problem at once', () => {
    expect(() => loadConfig({ PORT: 'abc' })).toThrow(/DATABASE_URL[\s\S]*AUTH_SECRET[\s\S]*PORT/);
  });

  it('never runs the fake payment partner in production', () => {
    expect(loadConfig(MINIMAL).PAYMENTS_DRIVER).toBe('fake');
    expect(loadConfig({ ...MINIMAL, NODE_ENV: 'production' }).PAYMENTS_DRIVER).toBe('none');
    expect(() =>
      loadConfig({ ...MINIMAL, NODE_ENV: 'production', PAYMENTS_DRIVER: 'fake' }),
    ).toThrow(/PAYMENTS_DRIVER: the fake payment driver is for development only/);
    expect(() => loadConfig({ ...MINIMAL, PAYMENTS_DRIVER: 'nexi' })).toThrow(/PAYMENTS_DRIVER/);
  });

  it('never runs the fake conservatore in production', () => {
    expect(loadConfig(MINIMAL).PRESERVATION_DRIVER).toBe('fake');
    expect(loadConfig({ ...MINIMAL, NODE_ENV: 'production' }).PRESERVATION_DRIVER).toBe('none');
    expect(() =>
      loadConfig({ ...MINIMAL, NODE_ENV: 'production', PRESERVATION_DRIVER: 'fake' }),
    ).toThrow(/PRESERVATION_DRIVER: the fake preservation driver is for development only/);
    expect(() => loadConfig({ ...MINIMAL, PRESERVATION_DRIVER: 'parer' })).toThrow(
      /PRESERVATION_DRIVER/,
    );
  });

  it('refuses a short secret', () => {
    expect(() => loadConfig({ ...MINIMAL, AUTH_SECRET: 'corto' })).toThrow(/AUTH_SECRET/);
  });

  it('refuses a half-configured SPID provider', () => {
    expect(() => loadConfig({ ...MINIMAL, SPID_OIDC_CLIENT_ID: 'registro' })).toThrow(
      /SPID: set all of/,
    );
  });

  it('treats empty values as not set', () => {
    const config = loadConfig({
      ...MINIMAL,
      SPID_OIDC_DISCOVERY_URL: '',
      SPID_OIDC_CLIENT_ID: '',
      PORT: '',
    });
    expect(config.SPID_OIDC_DISCOVERY_URL).toBeUndefined();
    expect(config.PORT).toBe(3001);
  });

  it('accepts SPID and CIE fully configured', () => {
    const config = loadConfig({
      ...MINIMAL,
      SPID_OIDC_DISCOVERY_URL: 'https://proxy.example.test/.well-known/openid-configuration',
      SPID_OIDC_CLIENT_ID: 'registro',
      SPID_OIDC_CLIENT_SECRET: 'secret',
    });
    expect(config.SPID_OIDC_CLIENT_ID).toBe('registro');
  });

  it('uses the fake payment driver and refuses one that does not exist yet', () => {
    expect(loadConfig(MINIMAL).PAYMENTS_DRIVER).toBe('fake');
    expect(() => loadConfig({ ...MINIMAL, PAYMENTS_DRIVER: 'pagoinrete' })).toThrow(
      /PAYMENTS_DRIVER: no payment driver "pagoinrete" yet/,
    );
  });

  it('wants every S3 setting with the S3 driver', () => {
    expect(() => loadConfig({ ...MINIMAL, STORAGE_DRIVER: 's3', S3_BUCKET: 'registro' })).toThrow(
      /S3_ENDPOINT[\s\S]*S3_REGION[\s\S]*S3_ACCESS_KEY_ID[\s\S]*S3_SECRET_ACCESS_KEY/,
    );
    expect(loadConfig(MINIMAL)).toMatchObject({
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
    expect(loadConfig({ ...MINIMAL, ...vapid })).toMatchObject(vapid);
    expect(loadConfig(MINIMAL).PUSH_SERVICE_HOSTS).toContain('fcm.googleapis.com');
    expect(
      loadConfig({ ...MINIMAL, PUSH_SERVICE_HOSTS: 'push.example, fcm.googleapis.com' })
        .PUSH_SERVICE_HOSTS,
    ).toEqual(['push.example', 'fcm.googleapis.com']);
    expect(() => loadConfig({ ...MINIMAL, VAPID_PUBLIC_KEY: keys.publicKey })).toThrow(
      /VAPID: set all of/,
    );
    expect(() =>
      loadConfig({ ...MINIMAL, ...vapid, VAPID_PRIVATE_KEY: generateVapidKeys().privateKey }),
    ).toThrow(/VAPID_PRIVATE_KEY: not the private key/);
    expect(() => loadConfig({ ...MINIMAL, ...vapid, VAPID_SUBJECT: 'scuola' })).toThrow(
      /VAPID_SUBJECT/,
    );
  });
});
