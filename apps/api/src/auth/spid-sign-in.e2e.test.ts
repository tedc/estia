import { randomInt } from 'node:crypto';
import { accessLog, auditLog, authAccounts, authSessions, memberships, users } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFakeOidc } from '../../test/fake-oidc';
import {
  createSchool,
  HAS_TEST_DATABASE,
  type Harness,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';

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
  const father = { id: newId('user'), email: `${newId('user')}@example.test` };
  const legacy = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    taxCode: `NRANNA${randomInt(10, 99)}A41H${randomInt(100, 999)}T`,
    subject: `sub-${newId('user')}`,
  };
  let schoolId: string;

  beforeAll(async () => {
    idp = await startFakeOidc(CLIENT);
    h = await startHarness({
      env: {
        SPID_OIDC_DISCOVERY_URL: idp.discoveryUrl,
        SPID_OIDC_CLIENT_ID: CLIENT.clientId,
        SPID_OIDC_CLIENT_SECRET: CLIENT.clientSecret,
      },
    });
    await h.owner.db.insert(users).values([
      { ...mother, displayName: 'Laura Verdi' },
      { id: father.id, email: father.email, displayName: 'Paolo Verdi' },
      { id: legacy.id, email: legacy.email, displayName: 'Anna Neri' },
    ]);
    // A link made before SEC-1: the email alone linked it, no codice fiscale was saved.
    await h.owner.db.insert(authAccounts).values({
      id: newId('authAccount'),
      userId: legacy.id,
      providerId: 'spid',
      accountId: legacy.subject,
    });
    schoolId = await createSchool(h, 'Istituto SPID');
    await h.owner.db.insert(memberships).values(
      [mother.id, legacy.id].map((userId) => ({
        id: newId('membership'),
        schoolId,
        userId,
        role: 'guardian' as const,
      })),
    );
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

  it('keeps one SPID identity per person, and records every link in the school (SEC-1)', async () => {
    for (let i = 0; i < 2; i++) {
      idp.state.nextClaims = { fiscal_number: `TINIT-${mother.taxCode}` };
      const { cookie } = await signInWithSpid();
      expect(cookie).toContain('better-auth.session_token=');
    }
    const links = await h.auth.db
      .select({ id: authAccounts.id })
      .from(authAccounts)
      .where(and(eq(authAccounts.userId, mother.id), eq(authAccounts.providerId, 'spid')));
    expect(links).toHaveLength(1);
    const rows = await h.owner.db
      .select({ action: auditLog.action, details: auditLog.details })
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, schoolId), eq(auditLog.targetId, mother.id)));
    expect(rows.map((r) => r.action)).toEqual(
      expect.arrayContaining(['identity.link', 'identity.unlink']),
    );
    expect(JSON.stringify(rows)).not.toContain(mother.taxCode);
  });

  it('never links in silence a person the school registered by email only', async () => {
    idp.state.nextClaims = { fiscal_number: 'TINIT-PLVRDI70A01H501Q', email: father.email };
    const { callback, cookie } = await signInWithSpid();
    expect(callback.statusCode).toBe(401);
    expect(callback.body).toContain('tax_code_not_registered');
    expect(cookie).not.toContain('better-auth.session_token=');
    const [after] = await h.auth.db.select().from(users).where(eq(users.id, father.id));
    expect(after?.taxCode).toBeNull();
  });

  it('saves the codice fiscale of a link made before, then refuses another one', async () => {
    idp.state.nextClaims = {
      sub: legacy.subject,
      fiscal_number: `TINIT-${legacy.taxCode}`,
      email: legacy.email,
    };
    const first = await signInWithSpid();
    expect(first.cookie).toContain('better-auth.session_token=');
    const [after] = await h.auth.db.select().from(users).where(eq(users.id, legacy.id));
    expect(after?.taxCode).toBe(legacy.taxCode);
    // Same email, same subject, another codice fiscale: not this person.
    idp.state.nextClaims = {
      sub: legacy.subject,
      fiscal_number: 'TINIT-SCNSCN80A01H501X',
      email: legacy.email,
    };
    const second = await signInWithSpid();
    expect(second.callback.statusCode).toBe(401);
    expect(second.callback.body).toContain('tax_code_mismatch');
  });

  it('signs in the person of the codice fiscale, not whom the same identity was linked to by email', async () => {
    // Before SEC-1 a SPID with a shared mailbox was linked to the other parent, registered
    // without a codice; its owner is registered too, with the codice the identity carries.
    const owner = {
      id: newId('user'),
      email: `${newId('user')}@example.test`,
      taxCode: `BNCMRA${randomInt(10, 99)}A41H${randomInt(100, 999)}K`,
    };
    const other = { id: newId('user'), email: `${newId('user')}@example.test` };
    const subject = `sub-${newId('user')}`;
    await h.owner.db.insert(users).values([
      { ...owner, displayName: 'Mario Bianchi' },
      { ...other, displayName: 'Lucia Bianchi' },
    ]);
    await h.owner.db.insert(memberships).values(
      [owner.id, other.id].map((userId) => ({
        id: newId('membership'),
        schoolId,
        userId,
        role: 'guardian' as const,
      })),
    );
    await h.owner.db.insert(authAccounts).values({
      id: newId('authAccount'),
      userId: other.id,
      providerId: 'spid',
      accountId: subject,
    });
    idp.state.nextClaims = {
      sub: subject,
      fiscal_number: `TINIT-${owner.taxCode}`,
      email: other.email,
    };
    const { cookie } = await signInWithSpid();
    const me = await h.app.inject({ method: 'GET', url: '/me', headers: { cookie } });
    expect(me.json()).toMatchObject({ user: { id: owner.id } });
    const links = await h.auth.db
      .select({ userId: authAccounts.userId })
      .from(authAccounts)
      .where(and(eq(authAccounts.providerId, 'spid'), eq(authAccounts.accountId, subject)));
    expect(links).toEqual([{ userId: owner.id }]);
    const [unlinked] = await h.owner.db
      .select({ details: auditLog.details })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, schoolId),
          eq(auditLog.action, 'identity.unlink'),
          eq(auditLog.targetId, other.id),
        ),
      );
    expect(unlinked?.details).toMatchObject({ reason: 'tax_code_of_another_person' });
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
