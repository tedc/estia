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
import { protocolPreservations, schools } from './schema';
import { withTenant } from './tenant';

const SHA = 'a'.repeat(64);

/** PROT-1: the daily register sent to preservation, once per school and day. */
describe.skipIf(!HAS_TEST_DATABASE)('daily register sent to preservation', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const rowOf = (date: string, school = () => a) => ({
    id: newId('protocolPreservation'),
    schoolId: school().school.id,
    date,
    sha256: SHA,
    entryCount: 0,
    channel: 'fake',
    requestedBy: school().teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one delivery per day, seen only by its own school', async () => {
    const row = rowOf('2026-11-02');
    expect(await run((tx) => tx.insert(protocolPreservations).values(row))).toBe('no error');
    expect(await run((tx) => tx.insert(protocolPreservations).values(rowOf('2026-11-02')))).toMatch(
      /protocol_preservations_date_unique/,
    );
    // Another school sends its own register of the same day.
    expect(
      await run(
        (tx) => tx.insert(protocolPreservations).values(rowOf('2026-11-02', () => b)),
        () => b,
      ),
    ).toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(protocolPreservations).where(eq(protocolPreservations.id, row.id)),
    );
    expect(seen).toEqual([]);
    expect(
      await run(
        (tx) => tx.insert(protocolPreservations).values(rowOf('2026-11-03', () => b)),
        () => a,
      ),
    ).toMatch(/row-level security/);
  });

  it('updates only the outcome, and a sent delivery has its package', async () => {
    const row = rowOf('2026-11-04');
    await run((tx) => tx.insert(protocolPreservations).values(row));
    const at = (set: Partial<typeof protocolPreservations.$inferInsert>) =>
      run((tx) =>
        tx.update(protocolPreservations).set(set).where(eq(protocolPreservations.id, row.id)),
      );
    expect(await at({ status: 'sent', sentAt: new Date() })).toMatch(
      /protocol_preservations_sent_check/,
    );
    expect(await at({ status: 'failed' })).toMatch(/protocol_preservations_failed_check/);
    expect(
      await at({
        status: 'sent',
        sentAt: new Date(),
        packageId: 'FAKE-1',
        attempts: 1,
        lastAttemptAt: new Date(),
        sha256: 'b'.repeat(64),
        entryCount: 2,
      }),
    ).toBe('no error');
    // A sent delivery never changes again, not even its outcome.
    expect(await at({ status: 'failed', failureReason: 'Rifiutato', sentAt: null })).toMatch(
      /protocol_preservation_sent/,
    );
    expect(await at({ packageId: 'FAKE-2' })).toMatch(/protocol_preservation_sent/);
    expect(await at({ date: '2026-11-05' })).toMatch(/permission denied/);
    expect(await at({ requestedBy: b.teacher.id })).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(protocolPreservations).where(eq(protocolPreservations.id, row.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('sends through the conservatore, empty days too, by the working day after', async () => {
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .select({
          mode: schools.preservationMode,
          empty: schools.preservationSendsEmptyDays,
          days: schools.preservationDeadlineDays,
          saturday: schools.preservationWorkingSaturday,
        })
        .from(schools),
    );
    expect(row).toEqual({ mode: 'service', empty: true, days: 1, saturday: false });
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            preservationMode: 'manual',
            preservationSendsEmptyDays: false,
            preservationDeadlineDays: 2,
            preservationWorkingSaturday: true,
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ preservationMode: 'paper' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_preservation_check/);
  });
});
