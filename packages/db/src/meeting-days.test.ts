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
import { meetingDays, meetingSlots, schools } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('general meeting afternoons (MEE-2)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const day = (school: SeededSchool, blocksPerTeacher = 1) => ({
    id: newId('meetingDay'),
    schoolId: school.school.id,
    date: '2027-03-04',
    fromTime: '15:00',
    toTime: '18:00',
    blockMinutes: 10,
    blocksPerTeacher,
    createdBy: school.teacher.id,
  });
  const slot = (school: SeededSchool, meetingDayId: string) => ({
    id: newId('meetingSlot'),
    schoolId: school.school.id,
    teacherId: school.teacher.id,
    startsAt: new Date('2027-03-04T14:00:00Z'),
    durationMinutes: 10,
    meetingDayId,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's afternoons to itself, never changed nor deleted", async () => {
    const d = day(a);
    expect(await run((tx) => tx.insert(meetingDays).values(d))).toBe('no error');
    expect(await run((tx) => tx.insert(meetingDays).values(day(a, 0)))).toMatch(
      /meeting_days_blocks_per_teacher_check/,
    );
    expect(
      await run((tx) =>
        tx.update(meetingDays).set({ blocksPerTeacher: 3 }).where(eq(meetingDays.id, d.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(meetingDays).where(eq(meetingDays.id, d.id)))).toMatch(
      /permission denied/,
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(meetingDays));
    expect(seen).toEqual([]);
    expect(await run((tx) => tx.insert(meetingSlots).values(slot(a, d.id)))).toBe('no error');
  });

  it('lets a slot point only at an afternoon of its own school', async () => {
    const other = day(b);
    expect(
      await run(
        (tx) => tx.insert(meetingDays).values(other),
        () => b,
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.insert(meetingSlots).values(slot(a, other.id)))).toMatch(
      /meeting_slots_day_fk/,
    );
  });

  it('lets the school choose the blocks per teacher of its afternoons', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ meetingDayBlocksPerTeacher: 2 })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
