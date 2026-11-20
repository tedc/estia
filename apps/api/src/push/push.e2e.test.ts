import {
  auditLog,
  createDatabase,
  type DatabaseHandle,
  memberships,
  notificationOutbox,
  pushSubscriptions,
} from '@registro/db';
import { addDays, DEFAULT_PUSH_SERVICE_HOSTS, newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { todayInItaly } from '../common/access';
import { deliverPending, LogTransport } from '../worker/deliver';
import { PushTransport, tenantPushStore } from '../worker/push';
import { FakeWebPushSender, generateVapidKeys } from '../worker/web-push';

const KEYS = {
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
};

/** The browsers of a person, saved from the API, and the worker that pushes to them (NOT-3). */
describe.skipIf(!HAS_TEST_DATABASE)('push notifications, end to end', () => {
  const vapid = generateVapidKeys();
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  const phone = `https://fcm.googleapis.com/fcm/send/${Date.now()}`;

  beforeAll(async () => {
    h = await startHarness({
      env: {
        VAPID_PUBLIC_KEY: vapid.publicKey,
        VAPID_PRIVATE_KEY: vapid.privateKey,
        VAPID_SUBJECT: 'mailto:registro@scuola.example',
      },
    });
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  const live = async (endpoint: string) =>
    h.owner.db
      .select()
      .from(pushSubscriptions)
      .where(
        and(eq(pushSubscriptions.schoolId, s.schoolId), eq(pushSubscriptions.endpoint, endpoint)),
      );

  it('gives the key to subscribe with and saves the browser, once', async () => {
    const empty = (await s.parent.client.get('/me/push-subscriptions')).json();
    expect(empty).toEqual({ publicKey: vapid.publicKey, subscriptions: [] });
    const id = await created(
      s.parent.client.post('/me/push-subscriptions', { endpoint: phone, keys: KEYS }),
    );
    // The same browser again: the same row.
    expect(
      await created(
        s.parent.client.post('/me/push-subscriptions', { endpoint: phone, keys: KEYS }),
      ),
    ).toBe(id);
    const mine = (await s.parent.client.get('/me/push-subscriptions')).json();
    expect(mine.subscriptions).toEqual([{ id, endpoint: phone, createdAt: expect.any(String) }]);
    // Nobody else sees it.
    expect((await s.teacher.client.get('/me/push-subscriptions')).json().subscriptions).toEqual([]);
    // The endpoint and the keys never go into the log of actions.
    const [row] = await h.owner.db.select().from(auditLog).where(eq(auditLog.targetId, id));
    expect(JSON.stringify(row?.details)).not.toContain('fcm.googleapis.com');
    expect(JSON.stringify(row?.details)).not.toContain(KEYS.auth);
  });

  it('refuses an address that is not a push service', async () => {
    expect(
      error(
        await s.parent.client.post('/me/push-subscriptions', {
          endpoint: 'https://192.168.1.10/hook',
          keys: KEYS,
        }),
      ),
    ).toEqual([400, 'push_endpoint_not_allowed']);
    expect(
      (
        await s.parent.client.post('/me/push-subscriptions', {
          endpoint: 'http://fcm.googleapis.com/fcm/send/x',
          keys: KEYS,
        })
      ).statusCode,
    ).toBe(400);
  });

  it('pushes a new grade to the browser, saying only the kind as the school chose', async () => {
    const sender = new FakeWebPushSender();
    const transport = new PushTransport(
      sender,
      tenantPushStore(app.db),
      'https://registro.scuola.example',
      DEFAULT_PUSH_SERVICE_HOSTS,
      new LogTransport(() => undefined),
    );
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-21',
        kind: 'oral',
        written: '7',
      }),
    );
    await deliverPending(app.db, transport, { onlySchools: [s.schoolId] });
    expect(sender.sent.filter((m) => m.endpoint === phone)).toEqual([
      {
        endpoint: phone,
        payload: {
          title: 'Registro',
          body: 'Un nuovo voto sul registro',
          url: 'https://registro.scuola.example',
        },
        ttlSeconds: 86400,
        urgency: 'normal',
      },
    ]);
    const rows = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(
          eq(notificationOutbox.userId, s.parent.userId),
          eq(notificationOutbox.channel, 'push'),
          eq(notificationOutbox.kind, 'grade'),
        ),
      );
    expect(rows.every((r) => r.status === 'sent')).toBe(true);

    // The school wants nothing but «there is news» on the lock screen.
    const principal = await addMember(s, 'principal', 'Dirigente');
    await created(principal.client.post('/school/push-settings', { detail: 'generic' }));
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-22',
        kind: 'oral',
        written: '8',
      }),
    );
    await deliverPending(app.db, transport, { onlySchools: [s.schoolId] });
    expect(sender.sent.at(-1)?.payload).toMatchObject({
      body: 'C’è una novità per te sul registro',
    });

    // The browser unsubscribed on its own: the service says 410, the row is ended.
    sender.answers.set(phone, 410);
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-23',
        kind: 'oral',
        written: '6',
      }),
    );
    await deliverPending(app.db, transport, { onlySchools: [s.schoolId] });
    expect((await live(phone)).map((r) => r.revokedReason)).toEqual(['expired']);
    const last = await h.owner.db
      .select()
      .from(notificationOutbox)
      .where(
        and(eq(notificationOutbox.userId, s.parent.userId), eq(notificationOutbox.channel, 'push')),
      );
    expect(last.some((r) => r.lastError === 'no_push_subscription' && r.status === 'skipped')).toBe(
      true,
    );
  });

  it('hands a browser to the new person who subscribes it, and lets me turn it off', async () => {
    const laptop = `https://updates.push.services.mozilla.com/wpush/v2/${Date.now()}`;
    await created(s.parent.client.post('/me/push-subscriptions', { endpoint: laptop, keys: KEYS }));
    const brother = await addMember(s, 'guardian', 'Zio Verdi');
    await created(brother.client.post('/me/push-subscriptions', { endpoint: laptop, keys: KEYS }));
    const rows = await live(laptop);
    expect(rows.find((r) => r.userId === s.parent.userId)?.revokedReason).toBe('replaced');
    expect(rows.find((r) => r.userId === brother.userId)?.revokedAt).toBeNull();
    await created(brother.client.post('/me/push-subscriptions/remove', { endpoint: laptop }));
    expect((await brother.client.get('/me/push-subscriptions')).json().subscriptions).toEqual([]);
  });

  it('ends the browsers of a person whose last membership ended, and pushes nothing (SEC-20)', async () => {
    const sender = new FakeWebPushSender();
    const transport = new PushTransport(
      sender,
      tenantPushStore(app.db),
      'https://registro.scuola.example',
      DEFAULT_PUSH_SERVICE_HOSTS,
      new LogTransport(() => undefined),
    );
    const tablet = `https://fcm.googleapis.com/fcm/send/tablet-${Date.now()}`;
    const left = await addMember(s, 'teacher', 'Docente trasferita');
    await created(left.client.post('/me/push-subscriptions', { endpoint: tablet, keys: KEYS }));
    // The membership ended yesterday: no sign-in in the school, and no more pushes.
    await h.owner.db
      .update(memberships)
      .set({ endsOn: addDays(todayInItaly(), -1) })
      .where(and(eq(memberships.userId, left.userId), eq(memberships.schoolId, s.schoolId)));
    await h.owner.db.insert(notificationOutbox).values({
      id: newId('notification'),
      schoolId: s.schoolId,
      userId: left.userId,
      kind: 'communication',
      channel: 'push',
      targetId: s.schoolId,
      mode: 'immediate',
    });
    await deliverPending(app.db, transport, { onlySchools: [s.schoolId] });
    expect(sender.sent.filter((m) => m.endpoint === tablet)).toEqual([]);
    expect((await live(tablet)).map((r) => r.revokedReason)).toEqual(['access_ended']);
  });

  it('says push is off when the deployment has no VAPID keys', async () => {
    const off = await startHarness();
    try {
      const school = await setUpSchool(off);
      expect(
        (await school.parent.client.get('/me/push-subscriptions')).json().publicKey,
      ).toBeNull();
      expect(
        error(
          await school.parent.client.post('/me/push-subscriptions', {
            endpoint: phone,
            keys: KEYS,
          }),
        ),
      ).toEqual([400, 'push_not_configured']);
    } finally {
      await off.close();
    }
  });
});
