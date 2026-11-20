import 'reflect-metadata';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  createDatabase,
  type DatabaseHandle,
  memberships,
  schools,
  withTenant,
} from '@registro/db';
import { type Id, newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../config';
import { createApp } from '../main';
import { createPasswordUser } from './accounts';

const APP_URL = process.env.TEST_DATABASE_URL;
const AUTH_URL = process.env.TEST_AUTH_DATABASE_URL;
const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;
const WEB_ORIGIN = 'http://localhost:3000';
const PASSWORD = 'una-password-lunga-abbastanza';

describe.skipIf(!APP_URL || !AUTH_URL || !OWNER_URL)('sign-in and school context', () => {
  let app: NestFastifyApplication;
  let owner: DatabaseHandle;
  let tenant: DatabaseHandle;
  let auth: DatabaseHandle;
  const schoolA = newId('school');
  const schoolB = newId('school');
  const teacherEmail = `${newId('user')}@example.test`;
  const guardianEmail = `${newId('user')}@example.test`;

  beforeAll(async () => {
    owner = createDatabase(OWNER_URL as string);
    tenant = createDatabase(APP_URL as string);
    auth = createDatabase(AUTH_URL as string);
    await owner.db.insert(schools).values([
      { id: schoolA, name: 'Istituto A', ministryCode: `TEST${schoolA.slice(-8)}` },
      { id: schoolB, name: 'Istituto B', ministryCode: `TEST${schoolB.slice(-8)}` },
    ]);
    // A teacher in A who is also a parent in A; a parent-only user in B.
    const teacherId = await createPasswordUser(auth.db, {
      email: teacherEmail,
      displayName: 'Docente',
      password: PASSWORD,
    });
    const guardianId = await createPasswordUser(auth.db, {
      email: guardianEmail,
      displayName: 'Genitore',
      password: PASSWORD,
    });
    await addRoles(tenant, schoolA, teacherId, ['teacher', 'guardian']);
    await addRoles(tenant, schoolB, guardianId, ['guardian']);

    app = await createApp(
      loadConfig({
        DATABASE_URL: APP_URL,
        AUTH_DATABASE_URL: AUTH_URL,
        AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
        WEB_ORIGIN,
        SIGN_IN_RATE_LIMIT: '100000',
      }),
    );
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([owner?.close(), tenant?.close(), auth?.close()]);
  });

  describe('password sign-in', () => {
    it('rejects a wrong password', async () => {
      const response = await signIn(teacherEmail, 'password-sbagliata-123');
      expect(response.statusCode).toBe(401);
    });

    it('refuses self sign-up', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/sign-up/email',
        headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
        payload: { email: `${newId('user')}@example.test`, password: PASSWORD, name: 'Intruso' },
      });
      expect(response.statusCode).toBeGreaterThanOrEqual(400);
    });

    it('tells which sign-in methods are on', async () => {
      const response = await app.inject({ method: 'GET', url: '/me/sign-in-methods' });
      expect(response.json()).toEqual({ password: true, spid: false, cie: false });
    });

    it('requires a session', async () => {
      expect((await app.inject({ method: 'GET', url: '/me' })).statusCode).toBe(401);
    });
  });

  describe('a teacher who is also a parent, signed in with a password', () => {
    let cookie: string;

    beforeAll(async () => {
      cookie = sessionCookie(await signIn(teacherEmail, PASSWORD));
    });

    it('keeps the session token in the httpOnly cookie, never in a body scripts can read', async () => {
      const response = await signIn(teacherEmail, PASSWORD);
      expect(response.statusCode).toBe(200);
      expect(response.json().token).toBeUndefined();
      expect(response.json().user).toBeDefined();
      const setCookie = String(response.headers['set-cookie']);
      expect(setCookie).toMatch(/HttpOnly/i);
      const session = await app.inject({
        method: 'GET',
        url: '/api/auth/get-session',
        headers: { cookie: sessionCookie(response) },
      });
      expect(session.statusCode).toBe(200);
      expect(session.json().session?.token).toBeUndefined();
      expect(session.json().session?.userId).toBeDefined();
    });

    it('lists schools and roles, acting only as teacher', async () => {
      const response = await app.inject({ method: 'GET', url: '/me', headers: { cookie } });
      expect(response.statusCode).toBe(200);
      const body = response.json();
      expect(body.signInMethod).toBe('password');
      expect(body.schools).toEqual([
        {
          schoolId: schoolA,
          schoolName: 'Istituto A',
          roles: ['teacher', 'guardian'],
          effectiveRoles: ['teacher'],
          secondFactorMissing: false,
        },
      ]);
    });

    it('gets a school context in their school', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/me/school',
        headers: { cookie, 'x-school-id': schoolA },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ schoolId: schoolA, effectiveRoles: ['teacher'] });
    });

    it('is refused in a school where they have no role', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/me/school',
        headers: { cookie, 'x-school-id': schoolB },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('not_a_member');
    });

    it('needs a valid school header', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/me/school',
        headers: { cookie, 'x-school-id': 'stu_x' },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe('school_required');
    });
  });

  describe('a parent signed in with a password', () => {
    it('cannot act: parents use SPID or CIE', async () => {
      const cookie = sessionCookie(await signIn(guardianEmail, PASSWORD));
      const response = await app.inject({
        method: 'GET',
        url: '/me/school',
        headers: { cookie, 'x-school-id': schoolB },
      });
      expect(response.statusCode).toBe(403);
      expect(response.json().error.code).toBe('sign_in_method_not_allowed');
    });
  });

  function signIn(email: string, password: string) {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: { email, password },
    });
  }
});

async function addRoles(
  db: DatabaseHandle,
  schoolId: Id<'school'>,
  userId: Id<'user'>,
  roles: ('teacher' | 'guardian')[],
) {
  await withTenant(db.db, schoolId, (tx) =>
    tx
      .insert(memberships)
      .values(roles.map((role) => ({ id: newId('membership'), schoolId, userId, role }))),
  );
}

function sessionCookie(response: { statusCode: number; headers: Record<string, unknown> }): string {
  expect(response.statusCode).toBe(200);
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [String(header)];
  return cookies.map((c: string) => c.split(';')[0]).join('; ');
}
