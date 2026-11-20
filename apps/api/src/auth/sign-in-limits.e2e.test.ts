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
