import { createDatabase, type DatabaseHandle, notificationOutbox } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { APP_URL, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, type SchoolFixture, setUpSchool } from '../../test/school';
import { deliverDigests, deliverPending, type OutgoingNotification } from './deliver';

/** The worker delivers the outbox once per row, and never to who may no longer receive it. */
describe.skipIf(!HAS_TEST_DATABASE)('notification worker', () => {
  let h: Harness;
  let s: SchoolFixture;
  let app: DatabaseHandle;
  let father: { userId: string };
  let fatherGuardianship: string;

  beforeAll(async () => {
    h = await startHarness();
    app = createDatabase(APP_URL as string);
    s = await setUpSchool(h);
    father = await addMember(s, 'guardian', 'Papà Verdi');
    fatherGuardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: father.userId,
        relationship: 'father',
      }),
    );
    // A grade notifies both parents.
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-21',
        kind: 'oral',
        written: '7',
      }),
    );
  });

  afterAll(async () => {
    await app?.close();
    await h?.close();
  });

  // The immediate ones: the digest goes out once a day (NOT-4).
  const rowsOf = async (userId: string) =>
    (
      await h.owner.db
        .select()
        .from(notificationOutbox)
        .where(eq(notificationOutbox.userId, userId))
    ).filter((r) => r.mode === 'immediate');

  it('skips a guardian excluded after the event, and sends to the other', async () => {
    expect((await rowsOf(s.parent.userId)).length).toBeGreaterThan(0);
    await created(
      s.secretary.post(`/guardianships/${fatherGuardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    const sent: OutgoingNotification[] = [];
    // Two workers at once: every row goes out once.
    const slow = {
      send: async (n: OutgoingNotification) => {
        await new Promise((r) => setTimeout(r, 20));
        sent.push(n);
      },
    };
    const only = { onlySchools: [s.schoolId] };
    await Promise.all([deliverPending(app.db, slow, only), deliverPending(app.db, slow, only)]);
    const ids = sent.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(sent.some((n) => n.userId === s.parent.userId)).toBe(true);
    expect(sent.some((n) => n.userId === father.userId)).toBe(false);
    for (const row of await rowsOf(father.userId))
      expect(row).toMatchObject({ status: 'skipped', lastError: 'recipient_no_longer_allowed' });
    for (const row of await rowsOf(s.parent.userId)) expect(row.status).toBe('sent');
  });

  it('retries a failed delivery, then gives up', async () => {
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-22',
        kind: 'written',
        written: '8',
      }),
    );
    const broken = {
      send: async () => {
        throw new TypeError('smtp down for mamma.verdi@example.test');
      },
    };
    for (let i = 0; i < 5; i++) await deliverPending(app.db, broken, { onlySchools: [s.schoolId] });
    const rows = (await rowsOf(s.parent.userId)).filter((r) => r.status !== 'sent');
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows)
      expect(row).toMatchObject({ status: 'failed', attempts: 5, lastError: 'TypeError' });
  });

  it("sends the day's digest in one message per person, once its hour has come", async () => {
    const digestRows = async () =>
      (
        await h.owner.db
          .select()
          .from(notificationOutbox)
          .where(eq(notificationOutbox.userId, s.parent.userId))
      ).filter((r) => r.mode === 'digest' && r.status === 'pending');
    const pending = await digestRows();
    expect(pending.length).toBeGreaterThan(1);
    const day = pending[0]?.digestOn as string;
    const digests: { userId: string; items: OutgoingNotification[] }[] = [];
    const transport = {
      send: async () => {},
      sendDigest: async (d: { userId: string; items: OutgoingNotification[] }) => {
        digests.push(d);
      },
    };
    const only = { onlySchools: [s.schoolId] };
    // Midday of the digest day: before the school's hour (18:00), nothing goes out.
    await deliverDigests(app.db, transport, { ...only, now: new Date(`${day}T10:00:00Z`) });
    expect(digests).toEqual([]);
    // The next day it is due: one message with all of them.
    const next = new Date(Date.parse(`${day}T10:00:00Z`) + 86_400_000);
    await deliverDigests(app.db, transport, { ...only, now: next });
    const forParent = digests.filter((d) => d.userId === s.parent.userId);
    expect(forParent).toHaveLength(1);
    expect(forParent[0]?.items.length).toBe(pending.length);
    expect(await digestRows()).toEqual([]);
    // Excluded since: the father's digest is skipped, not sent.
    expect(digests.some((d) => d.userId === father.userId)).toBe(false);
  });
});
