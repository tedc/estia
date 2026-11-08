import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { pushSubscriptions, schools } from './schema';
import { withTenant } from './tenant';

// A P-256 public key and an auth secret as a browser gives them (RFC 8291 §5).
const P256DH =
  'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const AUTH = 'BTBZMqHH6r4Tts7J_aSIgg';

describe.skipIf(!HAS_TEST_DATABASE)('push subscriptions (NOT-3)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const subscription = (
    school: SeededSchool,
    endpoint = 'https://fcm.googleapis.com/fcm/send/a',
  ) => ({
    id: newId('pushSubscription'),
    schoolId: school.school.id,
    userId: school.teacher.id,
    endpoint,
    p256dh: P256DH,
    auth: AUTH,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's subscriptions to itself, ended but never deleted", async () => {
    const s = subscription(a);
    expect(await run((tx) => tx.insert(pushSubscriptions).values(s))).toBe('no error');
    // One live row per endpoint.
    expect(await run((tx) => tx.insert(pushSubscriptions).values(subscription(a)))).toMatch(
      /push_subscriptions_live_endpoint_unique/,
    );
    expect(
      await run((tx) =>
        tx.insert(pushSubscriptions).values(subscription(a, 'http://192.168.1.10/hook')),
      ),
    ).toMatch(/push_subscriptions_endpoint_check/);
    // Only the end may change: not the endpoint, not the keys.
    expect(
      await run((tx) =>
        tx
          .update(pushSubscriptions)
          .set({ endpoint: 'https://fcm.googleapis.com/fcm/send/b' })
          .where(eq(pushSubscriptions.id, s.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(pushSubscriptions)
          .set({ revokedAt: new Date() })
          .where(eq(pushSubscriptions.id, s.id)),
      ),
    ).toMatch(/push_subscriptions_revoked_check/);
    expect(
      await run((tx) =>
        tx
          .update(pushSubscriptions)
          .set({ revokedAt: new Date(), revokedReason: 'user' })
          .where(eq(pushSubscriptions.id, s.id)),
      ),
    ).toBe('no error');
    // Ended, the same browser may subscribe again.
    expect(await run((tx) => tx.insert(pushSubscriptions).values(subscription(a)))).toBe(
      'no error',
    );
    expect(
      await run((tx) => tx.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(pushSubscriptions),
    );
    expect(seen).toEqual([]);
    expect(
      await run(
        (tx) => tx.insert(pushSubscriptions).values(subscription(a)),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });

  it('lets the school choose what a push says', async () => {
    expect(
      await run((tx) =>
        tx.update(schools).set({ pushDetail: 'generic' }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ pushDetail: 'everything' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_push_detail_check/);
  });
});
