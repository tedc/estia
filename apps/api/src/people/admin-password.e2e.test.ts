import { randomInt } from 'node:crypto';
import {
  auditLog,
  authAccounts,
  createDatabase,
  type DatabaseHandle,
  memberships,
  notificationOutbox,
  users,
} from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_URL,
  AUTH_URL,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import { choosePassword, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { createPasswordUser } from '../auth/accounts';
import { loadConfig } from '../config';
import { deliverPending, type OutgoingNotification } from '../worker/deliver';
import { invitationIssuer } from '../worker/invitations';

const taxCode = (name: string) => `${name}${randomInt(10, 99)}A41H${randomInt(100, 999)}Z`;

/**
 * SEC-2: nobody chooses another person's password. The office adds people, the person chooses
 * the password from an invitation; a password an office chose before stops signing in; a
 * person already registered elsewhere is told when a new school adds them.
 */
describe.skipIf(!HAS_TEST_DATABASE)('no password chosen by an administrator', () => {
  let h: Harness;
  let a: SchoolFixture;
  let b: SchoolFixture;
  let app: DatabaseHandle;
  let auth: DatabaseHandle;

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    auth = createDatabase(AUTH_URL as string);
    a = await setUpSchool(h);
    b = await setUpSchool(h);
  });

  afterAll(async () => {
    await Promise.all([app?.close(), auth?.close()]);
    await h?.close();
  });

  const outbox = (schoolId: string, userId: string) =>
    h.owner.db
      .select({ kind: notificationOutbox.kind, channel: notificationOutbox.channel })
      .from(notificationOutbox)
      .where(and(eq(notificationOutbox.schoolId, schoolId), eq(notificationOutbox.userId, userId)));

  it('refuses a password in the request, whatever the role', async () => {
    for (const role of ['teacher', 'secretary', 'guardian'])
      expect(
        error(
          await a.secretary.post('/members', {
            email: `${newId('user')}@example.test`,
            displayName: 'Persona',
            role,
            password: 'una-password-lunga-abbastanza',
          }),
        ),
      ).toEqual([400, 'password_not_accepted']);
  });

  it('sends the personnel an invitation, never a credential, and families nothing', async () => {
    const teacher = await a.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Prof. Nuovo',
      role: 'teacher',
    });
    expect(teacher.statusCode).toBe(201);
    expect(teacher.json()).toMatchObject({ invited: true });
    expect(teacher.json().existingAccount).toBeUndefined();
    const teacherId = teacher.json().userId;
    expect(await outbox(a.schoolId, teacherId)).toEqual([{ kind: 'invitation', channel: 'email' }]);
    const credentials = await h.auth.db
      .select()
      .from(authAccounts)
      .where(eq(authAccounts.userId, teacherId));
    expect(credentials).toEqual([]);

    const parent = await a.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Mamma',
      role: 'guardian',
    });
    expect(parent.json()).toMatchObject({ invited: false });
    expect(await outbox(a.schoolId, parent.json().userId)).toEqual([]);
  });

  it('records and tells the person when another school adds an existing account', async () => {
    const teacher = a.teacher;
    const response = await b.secretary.post('/members', {
      email: teacher.email,
      displayName: 'Prof. Rossi',
      role: 'teacher',
    });
    expect(response.statusCode).toBe(201);
    // The answer is the one of a new account (SEC-8); the teacher gets only the notice, and the
    // role waits for their acceptance.
    expect(response.json()).toMatchObject({ invited: true });
    expect(response.json().existingAccount).toBeUndefined();
    expect(await outbox(b.schoolId, teacher.userId)).toEqual([
      { kind: 'account_notice', channel: 'email' },
    ]);
    const [row] = await h.owner.db
      .select({ details: auditLog.details })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, b.schoolId),
          eq(auditLog.action, 'member.add'),
          eq(auditLog.targetId, response.json().membershipId),
        ),
      );
    expect(row?.details).toMatchObject({ newToSchool: true });
    expect(row?.details).not.toHaveProperty('existingAccount');
  });

  it('stops a password an office chose, until the person chooses one from an invitation', async () => {
    const email = `${newId('user')}@example.test`;
    const old = 'scelta-dalla-segreteria-di-un-altra-scuola';
    const userId = await createPasswordUser(h.auth.db, {
      email,
      displayName: 'Prof.',
      password: old,
    });
    await h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId: a.schoolId, userId, role: 'teacher' });
    // What migration 0291 does to the passwords an office chose before SEC-2.
    await h.owner.db
      .update(authAccounts)
      .set({ passwordInvalidatedAt: new Date() })
      .where(eq(authAccounts.userId, userId));
    const signIn = (password: string) =>
      h.app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/email',
        headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
        payload: { email, password },
      });
    const refused = await signIn(old);
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: 'PASSWORD_RESET_REQUIRED' });
    expect(refused.headers['set-cookie'] ?? '').not.toContain('session_token=');
    // A wrong password says what it always says: the check reveals nothing to a stranger.
    expect((await signIn('una-password-qualsiasi')).statusCode).toBe(401);

    // The office invites again everyone of the personnel without a password of their own.
    const invited = await a.secretary.post('/members/invitations', {});
    expect(invited.statusCode).toBe(201);
    expect(invited.json().invited).toContain(userId);
    expect(invited.json().invited).not.toContain(a.teacher.userId);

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
      { onlySchools: [a.schoolId], invitations: invitationIssuer(config, auth.db) },
    );
    const token = sent
      .find((n) => n.kind === 'invitation' && n.userId === userId)
      ?.link?.match(/reset-password\/([^?]+)/)?.[1];
    expect(token).toBeTruthy();
    const reset = await h.app.inject({
      method: 'POST',
      url: '/api/auth/reset-password',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: { token, newPassword: 'una-password-scelta-da-me' },
    });
    expect(reset.statusCode).toBe(200);
    expect((await signIn('una-password-scelta-da-me')).statusCode).toBe(200);
    expect((await signIn(old)).statusCode).toBe(401);
    const [set] = await h.owner.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, a.schoolId),
          eq(auditLog.action, 'password.set'),
          eq(auditLog.targetId, userId),
        ),
      );
    expect(set).toBeTruthy();
  });

  it('lets the person replace an office password from their own SPID session', async () => {
    const email = `${newId('user')}@example.test`;
    const old = 'scelta-dalla-segreteria-tanto-tempo-fa';
    const userId = await createPasswordUser(h.auth.db, {
      email,
      displayName: 'Prof.',
      password: old,
    });
    await h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId: a.schoolId, userId, role: 'teacher' });
    await h.owner.db
      .update(authAccounts)
      .set({ passwordInvalidatedAt: new Date() })
      .where(eq(authAccounts.userId, userId));
    const changed = await h.app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: {
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
        cookie: await identitySession(h, userId, 'spid'),
      },
      payload: { currentPassword: old, newPassword: 'una-password-tutta-mia' },
    });
    expect(changed.statusCode, changed.body).toBe(200);
    const signIn = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: { email, password: 'una-password-tutta-mia' },
    });
    // Before, the mark stayed: the person's own new password was refused as the office's.
    expect(signIn.statusCode, signIn.body).toBe(200);
  });

  it('invites only the personnel of the school', async () => {
    expect(
      error(await a.secretary.post('/members/invitations', { userIds: [a.parent.userId] })),
    ).toEqual([422, 'not_personnel']);
    expect(error(await a.teacher.client.post('/members/invitations', {}))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('registers a codice fiscale only for a person of this school alone (SEC-1)', async () => {
    const parent = await a.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Papà',
      role: 'guardian',
    });
    const parentId = parent.json().userId;
    const code = taxCode('PLVRDI');
    expect(
      (await a.secretary.post(`/members/${parentId}/tax-code`, { taxCode: code })).statusCode,
    ).toBe(201);
    const [after] = await h.auth.db.select().from(users).where(eq(users.id, parentId));
    expect(after?.taxCode).toBe(code);
    expect(await outbox(a.schoolId, parentId)).toContainEqual({
      kind: 'account_notice',
      channel: 'email',
    });
    expect(
      error(
        await a.secretary.post(`/members/${parentId}/tax-code`, { taxCode: taxCode('XXXXXX') }),
      ),
    ).toEqual([422, 'tax_code_mismatch']);

    // The teacher is also in school B: no single school writes the codice that opens both.
    expect(
      error(
        await a.secretary.post(`/members/${a.teacher.userId}/tax-code`, {
          taxCode: taxCode('RSSPRF'),
        }),
      ),
    ).toEqual([422, 'tax_code_other_school']);
    // Nor a codice already of someone else.
    const other = await a.secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Zio',
      role: 'guardian',
    });
    expect(
      error(await a.secretary.post(`/members/${other.json().userId}/tax-code`, { taxCode: code })),
    ).toEqual([422, 'tax_code_in_use']);
  });

  it('gives the student account the codice fiscale of the student (SEC-1)', async () => {
    const code = taxCode('STDNTE');
    const studentId = await created(
      a.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Neri',
        birthDate: '2008-02-01',
        taxCode: code,
      }),
    );
    const linked = await a.secretary.post(`/students/${studentId}/account`, {
      email: `${newId('user')}@example.test`,
    });
    expect(linked.statusCode).toBe(201);
    const [account] = await h.auth.db
      .select()
      .from(users)
      .where(eq(users.id, linked.json().userId));
    expect(account?.taxCode).toBe(code);

    // A parent's account is refused before anything is written on it.
    const parentEmail = (
      await h.auth.db.select().from(users).where(eq(users.id, a.parent.userId))
    )[0]?.email as string;
    const other = await created(
      a.secretary.post('/students', {
        givenName: 'Sara',
        familyName: 'Neri',
        birthDate: '2009-02-01',
        taxCode: taxCode('STDSRA'),
      }),
    );
    expect(
      error(await a.secretary.post(`/students/${other}/account`, { email: parentEmail })),
    ).toEqual([422, 'account_has_other_roles']);
    const [parent] = await h.auth.db.select().from(users).where(eq(users.id, a.parent.userId));
    expect(parent?.taxCode).toBeNull();
  });

  it('keeps the fixture password a person chose working', async () => {
    const email = `${newId('user')}@example.test`;
    const response = await a.secretary.post('/members', {
      email,
      displayName: 'Prof. Verdi',
      role: 'teacher',
    });
    await choosePassword(h, response.json().userId, 'una-password-lunga-abbastanza');
    const signIn = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: { email, password: 'una-password-lunga-abbastanza' },
    });
    expect(signIn.statusCode).toBe(200);
  });
});
