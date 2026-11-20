import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from './security-headers';

const base = {
  nonce: 'bm9uY2U=',
  apiUrl: 'https://api.scuola.example.test/',
  development: false,
  production: true,
  path: '/',
};

describe('the security headers of the pages (SEC-13)', () => {
  it('lets only the scripts with the nonce run, and talks only to itself and the API', () => {
    const csp = contentSecurityPolicy(base);
    expect(csp).toContain("script-src 'self' 'nonce-bm9uY2U=' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("connect-src 'self' https://api.scuola.example.test;");
    for (const directive of [
      "frame-ancestors 'none'",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'self'",
    ])
      expect(csp).toContain(directive);
    expect(contentSecurityPolicy({ ...base, development: true })).toContain("'unsafe-eval'");
  });

  it('frames nothing, sniffs nothing, and asks HTTPS only in production', () => {
    const headers = new Map(securityHeaders(base));
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('Permissions-Policy')).toMatch(/camera=\(\)/);
    expect(headers.get('Strict-Transport-Security')).toMatch(/max-age=63072000/);
    expect(
      new Map(securityHeaders({ ...base, production: false })).has('Strict-Transport-Security'),
    ).toBe(false);
  });

  it('sends no referrer from the pages whose address carries a secret', () => {
    const referrer = (path: string) =>
      new Map(securityHeaders({ ...base, path })).get('Referrer-Policy');
    expect(referrer('/scegli-password')).toBe('no-referrer');
    expect(referrer('/scuole/ABCD12345X/mad/conferma')).toBe('no-referrer');
    expect(referrer('/oggi')).toBe('same-origin');
  });
});
