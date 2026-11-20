import 'reflect-metadata';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { authSessions, createDatabase, type DatabaseHandle, schools } from '@registro/db';
import { type Id, newId, type SignInMethod } from '@registro/domain';
import { makeSignature } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import { loadConfig } from '../src/config';
import { createApp } from '../src/main';

export const APP_URL = process.env.TEST_DATABASE_URL;
export const AUTH_URL = process.env.TEST_AUTH_DATABASE_URL;
export const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;
export const HAS_TEST_DATABASE = Boolean(APP_URL && AUTH_URL && OWNER_URL);
export const WEB_ORIGIN = 'http://localhost:3000';
const AUTH_SECRET = 'test-secret-test-secret-test-secret-123';

export interface Harness {
  app: NestFastifyApplication;
  owner: DatabaseHandle;
  auth: DatabaseHandle;
  close: () => Promise<void>;
}

export async function startHarness(
  options: {
    logLevel?: string;
    logSink?: (line: string) => void;
    /** More configuration, as environment variables (`PUBLIC_RATE_LIMIT`, …). */
    env?: Record<string, string>;
  } = {},
): Promise<Harness> {
  const owner = createDatabase(OWNER_URL as string);
  const auth = createDatabase(AUTH_URL as string);
  const app = await createApp(
    loadConfig({
      DATABASE_URL: APP_URL,
      AUTH_DATABASE_URL: AUTH_URL,
      AUTH_SECRET,
      WEB_ORIGIN,
      STORAGE_LOCAL_DIR: await mkdtemp(join(tmpdir(), 'registro-attachments-')),
      ATTACHMENT_MAX_BYTES: String(64 * 1024),
      // Quiet tests: request lines only where a test asks for them.
      LOG_LEVEL: options.logLevel ?? 'warn',
      // Every test file signs in from 127.0.0.1 against one database: the limit per address is
      // tried by its own test (src/auth/sign-in-limits.e2e.test.ts).
      SIGN_IN_RATE_LIMIT: '100000',
      ...options.env,
    }),
    { logSink: options.logSink },
  );
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    owner,
    auth,
    close: async () => {
      await app.close();
      await Promise.all([owner.close(), auth.close()]);
    },
  };
}

export async function createSchool(h: Harness, name: string): Promise<Id<'school'>> {
  const id = newId('school');
  await h.owner.db.insert(schools).values({ id, name, ministryCode: `TEST${id.slice(-8)}` });
  return id;
}

/**
 * A password session. The schools ask a second factor of the offices and the presidenza (SEC-4):
 * the fixture marks the session as if the person had typed the code of their app, so module
 * tests act as they would; `secondFactor: false` leaves the session with the password alone
 * (the second factor itself is proved in src/auth/second-factor.e2e.test.ts).
 */
export async function passwordSession(
  h: Harness,
  email: string,
  password: string,
  options: { secondFactor?: boolean } = {},
): Promise<string> {
  const response = await h.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
    payload: { email, password },
  });
  if (response.statusCode !== 200)
    throw new Error(`sign-in failed: ${response.statusCode} ${response.body}`);
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [String(header)];
  const cookie = cookies.map((c) => c.split(';')[0]).join('; ');
  if (options.secondFactor !== false) {
    const token = sessionTokenOf(cookie);
    if (token)
      await h.auth.db
        .update(authSessions)
        .set({ secondFactor: 'totp' })
        .where(eq(authSessions.token, token));
  }
  return cookie;
}

/** The session token inside the signed cookie `better-auth.session_token=<token>.<signature>`. */
export function sessionTokenOf(cookie: string): string | null {
  const match = cookie.match(/better-auth\.session_token=([^;]+)/);
  if (!match?.[1]) return null;
  const value = decodeURIComponent(match[1]);
  return value.slice(0, value.lastIndexOf('.'));
}

/**
 * A session as SPID or CIE would create it, written directly: in tests there is no identity
 * provider, but the cookie is signed with the real secret, so the API path is the real one.
 */
export async function identitySession(
  h: Harness,
  userId: string,
  method: Exclude<SignInMethod, 'password'>,
): Promise<string> {
  const token = `${newId('authSession')}-token`;
  await h.auth.db.insert(authSessions).values({
    id: newId('authSession'),
    userId,
    token,
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    signInMethod: method,
  });
  return `better-auth.session_token=${token}.${await makeSignature(token, AUTH_SECRET)}`;
}

/** A JSON request as a signed-in person acting in a school. */
export function as(h: Harness, cookie: string, schoolId: string) {
  const request = (method: 'GET' | 'POST', url: string, payload?: unknown) =>
    h.app.inject({
      method,
      url,
      headers: {
        cookie,
        'x-school-id': schoolId,
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
      },
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  return {
    get: (url: string) => request('GET', url),
    post: (url: string, payload: unknown = {}) => request('POST', url, payload),
    /** Raw bytes, as attachments are uploaded. */
    postBytes: (url: string, payload: Buffer) =>
      h.app.inject({
        method: 'POST',
        url,
        headers: {
          cookie,
          'x-school-id': schoolId,
          origin: WEB_ORIGIN,
          'content-type': 'application/octet-stream',
        },
        payload,
      }),
  };
}
