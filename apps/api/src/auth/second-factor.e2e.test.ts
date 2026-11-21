import {
  accessLog,
  auditLog,
  authSessions,
  createDatabase,
  type DatabaseHandle,
  memberships,
} from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_URL,
  AUTH_URL,
  as,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  passwordSession,
  sessionTokenOf,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import { addMember, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { totpNow } from '../../test/totp';
import { loadConfig } from '../config';
import { deliverPending, type OutgoingNotification } from '../worker/deliver';
import { invitationIssuer } from '../worker/invitations';
import { createPasswordUser } from './accounts';

const PASSWORD = 'una-password-lunga-abbastanza';

/**
 * SEC-4: the second factor of the personnel. The school asks it of the presidenza and the
 * offices by default, and chooses for which roles; the session remembers it; SPID and CIE need
 * nothing more; turning it on and off and every recovery code used are in `audit_log`.
 */
describe.skipIf(!HAS_TEST_DATABASE)('second factor for the personnel', () => {
  let h: Harness;
  let s: SchoolFixture;
  const office = { email: `${newId('user')}@example.test`, userId: '' };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // A secretary who also teaches: without the second factor she still teaches.
    office.userId = await createPasswordUser(h.auth.db, {
      email: office.email,
      displayName: 'Segreteria Bianchi',
      password: PASSWORD,
    });
    await h.owner.db.insert(memberships).values(
      (['secretary', 'teacher'] as const).map((role) => ({
        id: newId('membership'),
        schoolId: s.schoolId,
        userId: office.userId,
        role,
      })),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  /** The worker sends the pending invitations; the person opens the link and chooses. */
  async function followInvitation(userId: string, password: string) {
    const app: DatabaseHandle = createDatabase(APP_URL as string);
    const auth: DatabaseHandle = createDatabase(AUTH_URL as string);
    try {
      const config = loadConfig({
        DATABASE_URL: APP_URL,
        AUTH_DATABASE_URL: AUTH_URL,
        AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
        WEB_ORIGIN,
      });
      const sent: OutgoingNotification[] = [];
      await deliverPending(
        app.db,
        { send: async (n) => void sent.push(n) },
        { onlySchools: [s.schoolId], invitations: invitationIssuer(config, auth.db) },
      );
      const token = sent
        .find((n) => n.kind === 'invitation' && n.userId === userId)
        ?.link?.match(/reset-password\/([^?]+)/)?.[1];
      expect(token).toBeTruthy();
      const reset = await post('/reset-password', { token, newPassword: password });
      expect(reset.statusCode, reset.body).toBe(200);
    } finally {
      await Promise.all([app.close(), auth.close()]);
    }
  }

  const post = (path: string, payload: unknown, cookie = '') =>
    h.app.inject({
      method: 'POST',
      url: `/api/auth${path}`,
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json', cookie },
      payload: payload as object,
    });
  const schoolContext = (cookie: string) =>
    h.app.inject({
      method: 'GET',
      url: '/me/school',
      headers: { cookie, 'x-school-id': s.schoolId, origin: WEB_ORIGIN },
    });
  const audited = async (action: string) =>
    h.owner.db
      .select({ id: auditLog.id, details: auditLog.details })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, s.schoolId),
          eq(auditLog.action, action),
          eq(auditLog.targetId, office.userId),
        ),
      );

  let totpUri = '';
  let backupCodes: string[] = [];
  /** A session opened with the password before the app was turned on. */
  let stale = '';

  it('binds no authenticator app with the password alone, until a link by email', async () => {
    stale = await passwordSession(h, office.email, PASSWORD, { secondFactor: false });
    // Whoever stole the password would bind their own phone and pass the school's rule.
    const refused = await post('/two-factor/enable', { password: PASSWORD }, stale);
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: 'SECOND_FACTOR_ENROLLMENT_LINK_REQUIRED' });
    // The person asks the link for themselves; a second ask waits for the first.
    const asked = await as(h, stale, s.schoolId).post('/me/second-factor/enrollment-link', {});
    expect(asked.statusCode, asked.body).toBe(200);
    expect(asked.json()).toEqual({ queued: true });
    expect(
      (await as(h, stale, s.schoolId).post('/me/second-factor/enrollment-link', {})).json(),
    ).toEqual({ queued: false });
    expect((await audited('second_factor.enrollment_link')).length).toBe(1);
    await followInvitation(office.userId, PASSWORD);
    // Choosing the password from the link closes every session (SEC-5): the stale one is reopened.
    expect((await schoolContext(stale)).statusCode).toBe(401);
    stale = await passwordSession(h, office.email, PASSWORD, { secondFactor: false });
  });

  it('keeps the office roles out of a password session without the second factor', async () => {
    const cookie = await passwordSession(h, office.email, PASSWORD, { secondFactor: false });
    const context = await schoolContext(cookie);
    expect(context.statusCode).toBe(200);
    expect(context.json().effectiveRoles).toEqual(['teacher']);
    const [row] = await h.auth.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.token, sessionTokenOf(cookie) as string));
    expect(row).toMatchObject({ signInMethod: 'password', secondFactor: null });
  });

  it('refuses a secretary with the password alone with a stable code', async () => {
    const email = `${newId('user')}@example.test`;
    const userId = await createPasswordUser(h.auth.db, {
      email,
      displayName: 'Solo segreteria',
      password: PASSWORD,
    });
    await h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId: s.schoolId, userId, role: 'secretary' });
    const cookie = await passwordSession(h, email, PASSWORD, { secondFactor: false });
    expect(error(await schoolContext(cookie))).toEqual([403, 'second_factor_required']);
    // The same person with SPID needs nothing more.
    expect((await schoolContext(await identitySession(h, userId, 'spid'))).statusCode).toBe(200);
  });

  it('turns the authenticator app on from the session, and the session counts as two factors', async () => {
    let cookie = await passwordSession(h, office.email, PASSWORD, { secondFactor: false });
    expect(
      (await post('/two-factor/enable', { password: 'sbagliata-sbagliata' }, cookie)).statusCode,
    ).toBe(400);
    const enabled = await post('/two-factor/enable', { password: PASSWORD }, cookie);
    expect(enabled.statusCode).toBe(200);
    totpUri = enabled.json().totpURI;
    backupCodes = enabled.json().backupCodes;
    expect(totpUri).toMatch(/^otpauth:\/\/totp\//);
    expect(backupCodes.length).toBeGreaterThanOrEqual(8);
    // Not on until the first code: an app set up and never confirmed asks nothing.
    expect((await audited('second_factor.enable')).length).toBe(0);

    const verified = await post('/two-factor/verify-totp', { code: totpNow(totpUri) }, cookie);
    expect(verified.statusCode).toBe(200);
    cookie = merged(cookie, verified.headers['set-cookie']);
    const context = await schoolContext(cookie);
    expect(context.json().effectiveRoles).toEqual(expect.arrayContaining(['secretary', 'teacher']));
    expect((await audited('second_factor.enable')).length).toBe(1);
    // The mark of the link is spent with the first app.
    expect((await post('/two-factor/enable', { password: PASSWORD }, stale)).json()).toMatchObject({
      code: 'SECOND_FACTOR_SESSION_REQUIRED',
    });
  });

  it('lets a session opened before with the password alone neither read nor change the app', async () => {
    for (const path of [
      '/two-factor/get-totp-uri',
      '/two-factor/generate-backup-codes',
      '/two-factor/disable',
    ]) {
      const response = await post(path, { password: PASSWORD }, stale);
      expect(response.statusCode, path).toBe(403);
      expect(response.json()).toMatchObject({ code: 'SECOND_FACTOR_SESSION_REQUIRED' });
    }
    expect((await audited('second_factor.disable')).length).toBe(0);
  });

  it('asks the code at every password sign-in, and never trusts a device', async () => {
    const first = await post('/sign-in/email', { email: office.email, password: PASSWORD });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({ twoFactorRedirect: true });
    const pending = cookiesOf(first.headers['set-cookie']);
    expect(pending).not.toContain('session_token=');
    expect(pending).toContain('two_factor=');

    const wrong = await post('/two-factor/verify-totp', { code: '000000' }, pending);
    expect(wrong.statusCode).toBe(401);
    // The wrong code is a refused sign-in of this person (SEC-11), not of nobody.
    const refused = await h.owner.db
      .select({ userId: accessLog.userId })
      .from(accessLog)
      .where(and(eq(accessLog.event, 'sign_in_failed'), eq(accessLog.userId, office.userId)));
    expect(refused.length).toBe(1);
    const verified = await post(
      '/two-factor/verify-totp',
      { code: totpNow(totpUri), trustDevice: true },
      pending,
    );
    expect(verified.statusCode).toBe(200);
    const cookies = cookiesOf(verified.headers['set-cookie']);
    expect(cookies).toContain('session_token=');
    expect(cookies).not.toContain('trust_device=');
    const [session] = await h.auth.db
      .select()
      .from(authSessions)
      .where(eq(authSessions.token, sessionTokenOf(cookies) as string));
    expect(session).toMatchObject({ signInMethod: 'password', secondFactor: 'totp' });
    expect((await schoolContext(cookies)).statusCode).toBe(200);
  });

  it('takes each recovery code once, and records its use', async () => {
    const code = backupCodes[0] as string;
    const signInWith = async (backup: string) => {
      const first = await post('/sign-in/email', { email: office.email, password: PASSWORD });
      return post(
        '/two-factor/verify-backup-code',
        { code: backup },
        cookiesOf(first.headers['set-cookie']),
      );
    };
    const used = await signInWith(code);
    expect(used.statusCode).toBe(200);
    const cookie = cookiesOf(used.headers['set-cookie']);
    expect((await schoolContext(cookie)).json().effectiveRoles).toContain('secretary');
    expect((await signInWith(code)).statusCode).toBe(401);
    expect((await audited('second_factor.backup_code_use')).length).toBe(1);
  });

  it('lets the school choose the roles, and only roles with a password', async () => {
    const principal = await addMember(s, 'principal', 'Dirigente');
    expect(
      error(await s.teacher.client.post('/school/second-factor-settings', { requiredFor: [] })),
    ).toEqual([403, 'role_required']);
    const before = await principal.client.get('/school/second-factor-settings');
    expect(before.json().requiredFor).toEqual(expect.arrayContaining(['principal', 'secretary']));
    expect(before.json().requiredFor).not.toContain('teacher');
    const saved = await principal.client.post('/school/second-factor-settings', {
      requiredFor: ['teacher', 'guardian', 'principal'],
    });
    expect(saved.statusCode, saved.body).toBe(201);
    const after = await principal.client.get('/school/second-factor-settings');
    expect(after.json().requiredFor).toEqual(['principal', 'teacher']);
    // Now a teacher with the password alone is refused; a secretary is not.
    const teacher = await passwordSession(h, s.teacher.email, PASSWORD, { secondFactor: false });
    expect(error(await schoolContext(teacher))).toEqual([403, 'second_factor_required']);
    const [row] = await h.owner.db
      .select({ details: auditLog.details })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, s.schoolId),
          eq(auditLog.action, 'school.second_factor_settings'),
        ),
      );
    expect(row?.details).toMatchObject({ requiredFor: ['teacher', 'guardian', 'principal'] });
    await principal.client.post('/school/second-factor-settings', {
      requiredFor: ['principal', 'vice_principal', 'ds_collaborator', 'dsga', 'secretary'],
    });
  });

  it('turns it off with the password, on record, and the session loses it', async () => {
    const first = await post('/sign-in/email', { email: office.email, password: PASSWORD });
    const verified = await post(
      '/two-factor/verify-totp',
      { code: totpNow(totpUri) },
      cookiesOf(first.headers['set-cookie']),
    );
    let cookie = cookiesOf(verified.headers['set-cookie']);
    const off = await post('/two-factor/disable', { password: PASSWORD }, cookie);
    expect(off.statusCode).toBe(200);
    cookie = merged(cookie, off.headers['set-cookie']);
    expect((await audited('second_factor.disable')).length).toBe(1);
    expect((await schoolContext(cookie)).json().effectiveRoles).toEqual(['teacher']);
  });

  it('tells /me whether the second factor is on and used', async () => {
    const cookie = await passwordSession(h, office.email, PASSWORD, { secondFactor: false });
    const me = as(h, cookie, s.schoolId);
    const body = (await me.get('/me')).json();
    expect(body.secondFactor).toEqual({ enabled: false, used: false });
    const school = body.schools.find((x: { schoolId: string }) => x.schoolId === s.schoolId);
    expect(school).toMatchObject({ secondFactorMissing: true });
    expect(school.effectiveRoles).toEqual(['teacher']);
  });
});

function cookiesOf(header: string | string[] | undefined): string {
  const list = Array.isArray(header) ? header : header ? [header] : [];
  return list
    .map((c) => c.split(';')[0] as string)
    .filter((c) => !c.endsWith('='))
    .join('; ');
}

/** The cookies of the browser after a response: new values replace the old ones. */
function merged(cookie: string, header: string | string[] | undefined): string {
  const jar = new Map(
    cookie
      .split('; ')
      .filter(Boolean)
      .map((c) => [c.slice(0, c.indexOf('=')), c] as const),
  );
  const list = Array.isArray(header) ? header : header ? [header] : [];
  for (const c of list) {
    const pair = c.split(';')[0] as string;
    const name = pair.slice(0, pair.indexOf('='));
    if (pair.endsWith('=') || /max-age=0/i.test(c)) jar.delete(name);
    else jar.set(name, pair);
  }
  return [...jar.values()].join('; ');
}
