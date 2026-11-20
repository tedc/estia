import { randomInt } from 'node:crypto';
import { accessLog, authSessions, users } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFakeOidc } from '../../test/fake-oidc';
import { HAS_TEST_DATABASE, type Harness, startHarness, WEB_ORIGIN } from '../../test/harness';

const CLIENT = { clientId: 'registro-test', clientSecret: 'registro-test-secret' };

/**
 * The whole SPID sign-in through OIDC, as iam-proxy-italia speaks it, against a fake provider:
 * discovery, authorization with PKCE and nonce, token exchange, signed id_token, userinfo with the
 * codice fiscale, session. What it does not prove is the SAML side of the proxy (AUTH-1).
 */
describe.skipIf(!HAS_TEST_DATABASE)('signing in with SPID through OIDC', () => {
  let h: Harness;
  let idp: Awaited<ReturnType<typeof startFakeOidc>>;
  const mother = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    // Unique per run: other tests register people with a codice fiscale too.
    taxCode: `VRDLRA${randomInt(10, 99)}A41H${randomInt(100, 999)}Z`,
  };

  beforeAll(async () => {
    idp = await startFakeOidc(CLIENT);
    h = await startHarness({
      env: {
        SPID_OIDC_DISCOVERY_URL: idp.discoveryUrl,
        SPID_OIDC_CLIENT_ID: CLIENT.clientId,
        SPID_OIDC_CLIENT_SECRET: CLIENT.clientSecret,
      },
    });
    await h.owner.db.insert(users).values({ ...mother, displayName: 'Laura Verdi' });
  });

  afterAll(async () => {
    await h?.close();
    await idp?.close();
  });

  /** The browser's round trip: start, the provider authenticates, back on the callback. */
  async function signInWithSpid() {
    const start = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/social',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: {
        provider: 'spid',
        callbackURL: `${WEB_ORIGIN}/`,
        errorCallbackURL: `${WEB_ORIGIN}/accesso`,
      },
    });
    expect(start.statusCode).toBe(200);
    const { code, state } = idp.authorize(start.json<{ url: string }>().url);
    const callback = await h.app.inject({
      method: 'GET',
      url: `/api/auth/callback/spid?code=${code}&state=${encodeURIComponent(state)}`,
      headers: { cookie: cookiesOf(start.headers['set-cookie']) },
    });
    return { callback, cookie: cookiesOf(callback.headers['set-cookie']) };
  }

  it('finds the person by codice fiscale and opens a SPID session', async () => {
    // SPID sends the code in the ETSI form and an email the school does not know.
    idp.state.nextClaims = {
      fiscal_number: `TINIT-${mother.taxCode}`,
      email: 'laura.privata@example.test',
      given_name: 'Laura',
      family_name: 'Verdi',
    };
    const { callback, cookie } = await signInWithSpid();
    expect(callback.statusCode).toBe(302);
    expect(callback.headers.location).toBe(`${WEB_ORIGIN}/`);
    expect(cookie).toContain('better-auth.session_token=');

    const me = await h.app.inject({ method: 'GET', url: '/me', headers: { cookie } });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ user: { id: mother.id }, signInMethod: 'spid' });
    const sessions = await h.auth.db
      .select({ method: authSessions.signInMethod })
      .from(authSessions)
      .where(eq(authSessions.userId, mother.id));
    expect(sessions.map((s) => s.method)).toEqual(['spid']);
  });

  it('opens no session for a person the school did not register', async () => {
    idp.state.nextClaims = { fiscal_number: 'TINIT-SCNSCN80A01H501X' };
    const { callback, cookie } = await signInWithSpid();
    expect(callback.statusCode).toBe(401);
    expect(callback.body).toContain('unknown_person');
    expect(cookie).not.toContain('better-auth.session_token=');
  });

  it('leaves the identity linked, the access and the refusal in access_log (SEC-11)', async () => {
    const mine = await h.owner.db
      .select({ event: accessLog.event, method: accessLog.method })
      .from(accessLog)
      .where(eq(accessLog.userId, mother.id));
    expect(mine).toEqual(
      expect.arrayContaining([
        { event: 'identity_linked', method: 'spid' },
        { event: 'sign_in', method: 'spid' },
      ]),
    );
    const refused = await h.owner.db
      .select({ method: accessLog.method })
      .from(accessLog)
      .where(and(eq(accessLog.event, 'sign_in_failed'), isNull(accessLog.userId)));
    expect(refused.map((r) => r.method)).toContain('spid');
  });

  it('refuses a code replayed after the provider spent it', async () => {
    idp.state.nextClaims = { fiscal_number: `TINIT-${mother.taxCode}` };
    const start = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/social',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: {
        provider: 'spid',
        callbackURL: `${WEB_ORIGIN}/`,
        errorCallbackURL: `${WEB_ORIGIN}/accesso`,
      },
    });
    const { code, state } = idp.authorize(start.json<{ url: string }>().url);
    const cookie = cookiesOf(start.headers['set-cookie']);
    const url = `/api/auth/callback/spid?code=${code}&state=${encodeURIComponent(state)}`;
    const first = await h.app.inject({ method: 'GET', url, headers: { cookie } });
    expect(cookiesOf(first.headers['set-cookie'])).toContain('better-auth.session_token=');
    const replay = await h.app.inject({ method: 'GET', url, headers: { cookie } });
    expect(cookiesOf(replay.headers['set-cookie'])).not.toContain('better-auth.session_token=');
  });
});

function cookiesOf(header: string | string[] | undefined): string {
  const list = Array.isArray(header) ? header : header ? [header] : [];
  return list.map((c) => c.split(';')[0]).join('; ');
}
