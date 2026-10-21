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
import { notificationOutbox } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('notification outbox', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants a digest day for digests, moves only the delivery state, is never deleted', async () => {
    const row = {
      id: newId('notification'),
      schoolId: a.school.id,
      userId: a.teacher.id,
      kind: 'grade' as const,
      channel: 'email' as const,
      targetId: 'grd_x',
      mode: 'digest' as const,
    };
    expect(await run((tx) => tx.insert(notificationOutbox).values(row))).toMatch(
      /notification_outbox_mode_check/,
    );
    expect(
      await run((tx) => tx.insert(notificationOutbox).values({ ...row, digestOn: '2026-10-21' })),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(notificationOutbox)
          .set({ status: 'sent', sentAt: new Date() })
          .where(eq(notificationOutbox.id, row.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(notificationOutbox)
          .set({ targetId: 'grd_y' })
          .where(eq(notificationOutbox.id, row.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(notificationOutbox).where(eq(notificationOutbox.id, row.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(notificationOutbox)),
    ).toEqual([]);
  });
});
