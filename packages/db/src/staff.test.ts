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
import { hourBankEntries, staffAbsences } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('staff absences and hour bank', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (school: SeededSchool, work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, school.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('takes hours only within one day, is cancelled and never edited', async () => {
    const absence = {
      id: newId('staffAbsence'),
      schoolId: a.school.id,
      userId: a.teacher.id,
      kind: 'illness' as const,
      startsOn: '2026-11-05',
      endsOn: '2026-11-06',
      recordedBy: a.teacher.id,
    };
    expect(
      await run(a, (tx) => tx.insert(staffAbsences).values({ ...absence, fromSlot: 1, toSlot: 2 })),
    ).toMatch(/staff_absences_slots_check/);
    expect(await run(a, (tx) => tx.insert(staffAbsences).values(absence))).toBe('no error');
    expect(
      await run(a, (tx) =>
        tx.update(staffAbsences).set({ kind: 'leave' }).where(eq(staffAbsences.id, absence.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffAbsences)),
    ).toEqual([]);
  });

  it('wants positive minutes except for corrections', async () => {
    const entry = {
      id: newId('hourBankEntry'),
      schoolId: a.school.id,
      teacherId: a.teacher.id,
      date: '2026-11-05',
      kind: 'owed' as const,
      minutes: -60,
      recordedBy: a.teacher.id,
    };
    expect(await run(a, (tx) => tx.insert(hourBankEntries).values(entry))).toMatch(
      /hour_bank_entries_minutes_check/,
    );
    expect(
      await run(a, (tx) => tx.insert(hourBankEntries).values({ ...entry, kind: 'adjustment' })),
    ).toBe('no error');
  });
});
