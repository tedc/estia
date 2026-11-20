import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { memberships, notificationOutbox, schools } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createSchool,
  HAS_TEST_DATABASE,
  type Harness,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import { createPasswordUser } from './accounts';

const PASSWORD = 'una-password-lunga-abbastanza';

/** A fresh address for each run: the windows of the limit per address live in the database. */
const someIpv4 = () =>
  `198.51.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
const someIpv6Net = () =>
  `2001:db8:${Math.floor(Math.random() * 0xffff).toString(16)}:${Math.floor(Math.random() * 0xffff).toString(16)}`;

function signIn(
  h: Harness,
  email: string,
  password: string,
  options: { remoteAddress?: string; forwardedFor?: string } = {},
) {
  return h.app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email',
    headers: {
      origin: WEB_ORIGIN,
      'content-type': 'application/json',
      ...(options.forwardedFor ? { 'x-forwarded-for': options.forwardedFor } : {}),
    },
    ...(options.remoteAddress ? { remoteAddress: options.remoteAddress } : {}),
    payload: { email, password },
  });
}

/**
 * A sign-in sent over a real socket with the path as written: `app.inject` would normalize dot
 * segments (`/./`, `/%2e/`) before Fastify sees them, and an attacker's client does not.
 */
function rawSignIn(port: number, path: string, email: string, password: string) {
  const body = JSON.stringify({ email, password });
  return new Promise<number>((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        method: 'POST',
        path,
        headers: {
          origin: WEB_ORIGIN,
          'content-type': 'application/json',
          'content-length': Buffer.byteLength(body),
        },
      },
      (res) => {
        res.resume();
        res.on('end', () => resolve(res.statusCode ?? 0));
      },
    );
    req.on('error', reject);
    req.end(body);
  });
}

/** The limits on sign-in (SEC-3): per account from any address, per address whatever it says. */
describe.skipIf(!HAS_TEST_DATABASE)('limits on sign-in', () => {
  describe('the counter per account', () => {
    let h: Harness;
    let schoolId: string;
    let secretaryId: string;
    const email = `${newId('user')}@example.test`;
    let userId: string;

    beforeAll(async () => {
      h = await startHarness();
      schoolId = await createSchool(h, 'Istituto dei tentativi');
      // The school chose three failures and a first wait of 30 seconds.
      await h.owner.db
        .update(schools)
        .set({ signInLockoutThreshold: 3, signInLockoutSeconds: 30 })
        .where(eq(schools.id, schoolId));
      userId = await createPasswordUser(h.auth.db, {
        email,
        displayName: 'Docente',
        password: PASSWORD,
      });
      secretaryId = await createPasswordUser(h.auth.db, {
        email: `${newId('user')}@example.test`,
        displayName: 'Segreteria',
        password: PASSWORD,
      });
      await h.owner.db.insert(memberships).values([
        { id: newId('membership'), schoolId, userId, role: 'teacher' },
        { id: newId('membership'), schoolId, userId: secretaryId, role: 'secretary' },
      ]);
    });

    afterAll(async () => {
      await h?.close();
    });

    it('makes the account wait after the school’s failures, from any address, the right password too', async () => {
      for (let i = 0; i < 3; i++)
        expect(
          (await signIn(h, email, 'password-sbagliata-123', { remoteAddress: someIpv4() }))
            .statusCode,
        ).toBe(401);
      const locked = await signIn(h, email.toUpperCase(), PASSWORD, { remoteAddress: someIpv4() });
      expect(locked.statusCode).toBe(429);
      expect(locked.json().error.code).toBe('sign_in_locked');
      expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
      expect(Number(locked.headers['retry-after'])).toBeLessThanOrEqual(30);
    });

    it('tells the person and the secretary once', async () => {
      const rows = await h.owner.db
        .select({ userId: notificationOutbox.userId })
        .from(notificationOutbox)
        .where(
          and(
            eq(notificationOutbox.kind, 'sign_in_lockout'),
            eq(notificationOutbox.schoolId, schoolId),
          ),
        );
      const told = new Set(rows.map((r) => r.userId));
      expect(told).toEqual(new Set([userId, secretaryId]));
    });

    it('is not dodged by dot segments or encodings in the path', async () => {
      const other = `${newId('user')}@example.test`;
      const otherId = await createPasswordUser(h.auth.db, {
        email: other,
        displayName: 'Altro docente',
        password: PASSWORD,
      });
      await h.owner.db
        .insert(memberships)
        .values({ id: newId('membership'), schoolId, userId: otherId, role: 'teacher' });
      await h.app.listen({ port: 0, host: '127.0.0.1' });
      const { port } = h.app.getHttpServer().address() as AddressInfo;
      // Three failures (the school's threshold), each through a path written differently.
      const answers: number[] = [];
      for (const path of [
        '/api/auth/./sign-in/email',
        '/api/auth/%2e/sign-in/email',
        '/api/auth/x/../sign-in/email',
      ])
        answers.push(await rawSignIn(port, path, other, 'password-sbagliata-123'));
      expect(answers).toEqual([401, 401, 401]);
      // The account waits, whichever way the path is written.
      expect(await rawSignIn(port, '/api/auth/sign-in/./email', other, PASSWORD)).toBe(429);
      expect(await rawSignIn(port, '/api/auth/sign-in/email', other, PASSWORD)).toBe(429);
    });

    it('lets no more than the threshold through when the guesses arrive all together', async () => {
      const target = `${newId('user')}@example.test`;
      const targetId = await createPasswordUser(h.auth.db, {
        email: target,
        displayName: 'Docente bersaglio',
        password: PASSWORD,
      });
      await h.owner.db
        .insert(memberships)
        .values({ id: newId('membership'), schoolId, userId: targetId, role: 'teacher' });
      // Twelve guesses at once, from twelve addresses: the school's threshold is three.
      const answers = await Promise.all(
        Array.from({ length: 12 }, () =>
          signIn(h, target, 'password-sbagliata-123', { remoteAddress: someIpv4() }).then(
            (r) => r.statusCode,
          ),
        ),
      );
      expect(answers.filter((a) => a === 401).length).toBeLessThanOrEqual(3);
      expect(answers.every((a) => a === 401 || a === 429)).toBe(true);
    });

    it('lets a whole staff choose their passwords from the school’s one address', async () => {
      // The day of the invitations: every teacher opens the link from the school's network.
      // The token of the link is the secret; the limit is the one of sign-in, not a tighter one.
      const remoteAddress = someIpv4();
      const answers = new Set<number>();
      for (let i = 0; i < 25; i++)
        answers.add(
          (
            await h.app.inject({
              method: 'POST',
              url: '/api/auth/reset-password',
              headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
              remoteAddress,
              payload: { token: `link-${i}`, newPassword: PASSWORD },
            })
          ).statusCode,
        );
      expect(answers.has(429)).toBe(false);
    });

    it('answers an email nobody has the same way', async () => {
      const nobody = `${newId('user')}@example.test`;
      const answers: number[] = [];
      for (let i = 0; i < 6; i++)
        answers.push(
          (await signIn(h, nobody, 'password-sbagliata-123', { remoteAddress: someIpv4() }))
            .statusCode,
        );
      // The register's default: five failures, then the wait.
      expect(answers).toEqual([401, 401, 401, 401, 401, 429]);
    });
  });

  describe('the limit per address', () => {
    let h: Harness;

    beforeAll(async () => {
      h = await startHarness({ env: { SIGN_IN_RATE_LIMIT: '3', TRUST_PROXY: '1' } });
    });

    afterAll(async () => {
      await h?.close();
    });

    const tryFrom = (options: { remoteAddress?: string; forwardedFor?: string }) =>
      signIn(h, `${newId('user')}@example.test`, 'password-sbagliata-123', options);

    it('is not dodged by a forged X-Forwarded-For on the left', async () => {
      const client = someIpv4();
      const answers: number[] = [];
      for (let i = 0; i < 4; i++)
        answers.push(
          (await tryFrom({ remoteAddress: '10.0.0.2', forwardedFor: `${someIpv4()}, ${client}` }))
            .statusCode,
        );
      expect(answers).toEqual([401, 401, 401, 429]);
      // Another client behind the same proxy is not held up.
      expect(
        (await tryFrom({ remoteAddress: '10.0.0.2', forwardedFor: someIpv4() })).statusCode,
      ).toBe(401);
    });

    it('counts the addresses of one IPv6 /64 once', async () => {
      const net = someIpv6Net();
      const answers: number[] = [];
      for (const host of ['1', 'a:b:c:d', '2', 'ffff:1:2:3'])
        answers.push(
          (
            await tryFrom({
              remoteAddress: '10.0.0.2',
              forwardedFor: `${net}:${host.includes(':') ? host : `0:0:0:${host}`}`,
            })
          ).statusCode,
        );
      expect(answers).toEqual([401, 401, 401, 429]);
    });
  });
});
