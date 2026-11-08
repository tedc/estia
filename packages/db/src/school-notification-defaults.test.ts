import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { schoolNotificationDefaults } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)("the school's notification defaults", () => {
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

  it("keeps each school's choices to itself, one per kind and channel, changed in place", async () => {
    const row = {
      schoolId: a.school.id,
      kind: 'absence' as const,
      channel: 'email' as const,
      mode: 'immediate' as const,
    };
    expect(await run((tx) => tx.insert(schoolNotificationDefaults).values(row))).toBe('no error');
    expect(await run((tx) => tx.insert(schoolNotificationDefaults).values(row))).toMatch(
      /school_notification_defaults_school_id_kind_channel_pk|duplicate key/,
    );
    expect(
      await run((tx) =>
        tx
          .update(schoolNotificationDefaults)
          .set({ mode: 'digest', updatedAt: new Date() })
          .where(
            and(
              eq(schoolNotificationDefaults.kind, 'absence'),
              eq(schoolNotificationDefaults.channel, 'email'),
            ),
          ),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.delete(schoolNotificationDefaults))).toMatch(/permission denied/);
    // Another school cannot see it nor write a row for school A.
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) =>
        tx.select().from(schoolNotificationDefaults),
      ),
    ).toEqual([]);
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx.insert(schoolNotificationDefaults).values({ ...row, kind: 'grade' }),
        ),
      ),
    ).toMatch(/row-level security/);
  });
});
