import {
  accessLog,
  createDatabase,
  type DatabaseHandle,
  notificationOutbox,
  users,
} from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  APP_URL,
  AUTH_URL,
  HAS_TEST_DATABASE,
  type Harness,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';
import { loadConfig } from '../config';
import { deliverPending, type OutgoingNotification } from './deliver';
import { invitationIssuer } from './invitations';

/** A teacher imported without a password gets an invitation with a single-use link. */
describe.skipIf(!HAS_TEST_DATABASE)('invitation of an imported teacher', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let auth: DatabaseHandle;
  const email = 'docente.invitato@example.test';

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    auth = createDatabase(AUTH_URL as string);
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await Promise.all([app?.close(), auth?.close()]);
    await h?.close();
  });

  it('queues the invitation, sends a link once, and the link sets the password once', async () => {
    const csv = `email;nome\n${email};Prof. Invitato\n`;
    expect((await s.secretary.post('/imports', { kind: 'teachers', csv })).json()).toMatchObject({
      created: 1,
    });
    // The teachers of the fixture got their own invitation when the office added them (SEC-2).
    const [invited] = await h.owner.db.select().from(users).where(eq(users.email, email));
    const [queued] = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.schoolId, s.schoolId),
          eq(notificationOutbox.kind, 'invitation'),
          eq(notificationOutbox.userId, invited?.id as string),
        ),
      );
    expect(queued).toMatchObject({ channel: 'email', mode: 'immediate', status: 'pending' });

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
    const invitation = sent.find((n) => n.kind === 'invitation' && n.userId === invited?.id);
    const token = invitation?.link?.match(/reset-password\/([^?]+)/)?.[1];
    expect(token).toBeTruthy();

    const reset = (newPassword: string) =>
      h.app.inject({
        method: 'POST',
        url: '/api/auth/reset-password',
        headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
        payload: { token, newPassword },
      });
    expect((await reset('una-password-scelta-da-me')).statusCode).toBe(200);
    expect((await reset('un-altra-password-ancora')).statusCode).toBe(400);
    const signIn = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
      payload: { email, password: 'una-password-scelta-da-me' },
    });
    expect(signIn.statusCode).toBe(200);
    // The password chosen and the first access are in access_log (SEC-11).
    const [user] = await h.owner.db.select().from(users).where(eq(users.email, email));
    const events = await h.owner.db
      .select({ event: accessLog.event })
      .from(accessLog)
      .where(eq(accessLog.userId, user?.id ?? ''));
    expect(events.map((e) => e.event)).toEqual(expect.arrayContaining(['password_set', 'sign_in']));
    expect(events.filter((e) => e.event === 'password_set')).toHaveLength(1);
  });
});
