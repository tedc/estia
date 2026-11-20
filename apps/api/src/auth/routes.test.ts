import type { FastifyRequest } from 'fastify';
import { describe, expect, it } from 'vitest';
import { isAuthRoute, toFetchRequest, withoutSessionToken } from './routes';

const json = new Response('', { headers: { 'content-type': 'application/json' } });

describe('withoutSessionToken (SEC-6)', () => {
  it('removes every token, in lists and nested objects too', () => {
    const body = {
      token: 'a',
      session: { token: 'b', userId: 'usr_1' },
      sessions: [
        { id: 's1', token: 'c' },
        { id: 's2', nested: { token: 'd' } },
      ],
    };
    const text = withoutSessionToken(JSON.stringify(body), json);
    expect(text).not.toMatch(/token/);
    expect(JSON.parse(text)).toEqual({
      session: { userId: 'usr_1' },
      sessions: [{ id: 's1' }, { id: 's2', nested: {} }],
    });
    expect(JSON.parse(withoutSessionToken('[{"token":"x","id":1}]', json))).toEqual([{ id: 1 }]);
  });

  it('leaves what is not JSON as it is', () => {
    expect(withoutSessionToken('token', new Response(''))).toBe('token');
  });
});

describe('isAuthRoute (SEC-6)', () => {
  it('lets through only the paths the register uses', () => {
    expect(isAuthRoute('POST', '/api/auth/sign-in/email')).toBe(true);
    expect(isAuthRoute('GET', '/api/auth/get-session')).toBe(true);
    expect(isAuthRoute('GET', '/api/auth/callback/spid?code=1&state=2')).toBe(true);
    expect(isAuthRoute('GET', '/api/auth/reset-password/abc?callbackURL=x')).toBe(true);
    expect(isAuthRoute('POST', '/api/auth/reset-password')).toBe(true);
    expect(isAuthRoute('POST', '/api/auth/update-user')).toBe(false);
    expect(isAuthRoute('GET', '/api/auth/list-sessions')).toBe(false);
    expect(isAuthRoute('GET', '/api/auth/sign-in/email')).toBe(false);
    expect(isAuthRoute('GET', '/api/auth/callback/google')).toBe(false);
    expect(isAuthRoute('POST', '/api/auth/two-factor/verify-totp')).toBe(true);
    expect(isAuthRoute('POST', '/api/auth/two-factor/verify-backup-code')).toBe(true);
    expect(isAuthRoute('POST', '/api/auth/two-factor/enable')).toBe(true);
    expect(isAuthRoute('POST', '/api/auth/two-factor/send-otp')).toBe(false);
    expect(isAuthRoute('POST', '/api/auth/change-password')).toBe(true);
  });
});

describe('toFetchRequest (SEC-3)', () => {
  it('tells Better Auth only the address Fastify trusts', () => {
    const request = {
      method: 'GET',
      url: '/api/auth/get-session',
      ip: '203.0.113.9',
      headers: {
        'x-forwarded-for': '1.2.3.4, 5.6.7.8',
        'x-real-ip': '1.2.3.4',
        'cf-connecting-ip': '1.2.3.4',
        cookie: 'a=b',
      },
    } as unknown as FastifyRequest;
    const fetched = toFetchRequest(request, 'http://localhost:3001');
    expect(fetched.headers.get('x-forwarded-for')).toBe('203.0.113.9');
    expect(fetched.headers.get('x-real-ip')).toBeNull();
    expect(fetched.headers.get('cf-connecting-ip')).toBeNull();
    expect(fetched.headers.get('cookie')).toBe('a=b');
  });
});
