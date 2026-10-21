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
import { attachments } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('attachments', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const row = (overrides: Partial<typeof attachments.$inferInsert> = {}) => ({
    id: newId('attachment'),
    schoolId: a.school.id,
    ownerKind: 'communication' as const,
    ownerId: 'com_x',
    filename: 'circolare.pdf',
    contentType: 'application/pdf',
    sizeBytes: 10,
    sha256: 'a'.repeat(64),
    storageKey: `${a.school.id}/${newId('attachment')}`,
    uploadedBy: a.teacher.id,
    ...overrides,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('refuses a storage key that could be a path, keeps the row unchanged', async () => {
    expect(
      await run((tx) => tx.insert(attachments).values(row({ storageKey: '../etc/passwd' }))),
    ).toMatch(/attachments_key_check/);
    const valid = row();
    expect(await run((tx) => tx.insert(attachments).values(valid))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(attachments).set({ filename: 'altro.pdf' }).where(eq(attachments.id, valid.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(attachments).where(eq(attachments.id, valid.id)))).toMatch(
      /permission denied/,
    );
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(attachments)),
    ).toEqual([]);
  });
});
