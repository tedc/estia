import { describe, expect, it } from 'vitest';
import { loadConfig } from './config';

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
});
