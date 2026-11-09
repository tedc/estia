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
import {
  hourBankEntries,
  schools,
  staffAttendanceClosings,
  staffBadges,
  staffClockIns,
  staffRestRequests,
  staffSchedules,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('presence of the personnel (PERS-13)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const clockIn = (
    school: SeededSchool,
    over: Partial<typeof staffClockIns.$inferInsert> = {},
  ) => ({
    id: newId('staffClockIn'),
    schoolId: school.school.id,
    userId: school.teacher.id,
    date: '2026-10-13',
    time: '07:30',
    direction: 'in',
    source: 'device',
    recordedBy: school.teacher.id,
    ...over,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's timetables and clock-ins to itself, cancelled never deleted", async () => {
    const schedule = {
      id: newId('staffSchedule'),
      schoolId: a.school.id,
      userId: a.teacher.id,
      weekday: 2,
      kind: 'shift',
      startsAt: '07:30',
      endsAt: '14:42',
      validFrom: '2026-09-01',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(staffSchedules).values(schedule))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(staffSchedules)
          .values({ ...schedule, id: newId('staffSchedule'), endsAt: '07:00' }),
      ),
    ).toMatch(/staff_schedules_times_check/);
    expect(
      await run((tx) =>
        tx
          .update(staffSchedules)
          .set({ endsAt: '15:00' })
          .where(eq(staffSchedules.id, schedule.id)),
      ),
    ).toMatch(/permission denied/);
    const c = clockIn(a);
    expect(await run((tx) => tx.insert(staffClockIns).values(c))).toBe('no error');
    expect(await run((tx) => tx.delete(staffClockIns).where(eq(staffClockIns.id, c.id)))).toMatch(
      /permission denied/,
    );
    expect(
      await run((tx) =>
        tx.update(staffClockIns).set({ time: '07:00' }).where(eq(staffClockIns.id, c.id)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffClockIns));
    expect(seen).toEqual([]);
  });

  it('takes a clock-in once, and a correction by hand only with its reason', async () => {
    const c = clockIn(a, { time: '14:42', direction: 'out' });
    expect(await run((tx) => tx.insert(staffClockIns).values(c))).toBe('no error');
    expect(
      await run((tx) => tx.insert(staffClockIns).values({ ...c, id: newId('staffClockIn') })),
    ).toMatch(/staff_clock_ins_once_idx/);
    expect(
      await run((tx) =>
        tx.insert(staffClockIns).values(clockIn(a, { time: '16:00', source: 'manual' })),
      ),
    ).toMatch(/staff_clock_ins_reason_check/);
    expect(
      await run((tx) =>
        tx
          .insert(staffClockIns)
          .values(clockIn(a, { time: '16:00', source: 'manual', reason: 'Badge dimenticato' })),
      ),
    ).toBe('no error');
  });

  it('gives a badge to one person at a time', async () => {
    const badge = {
      id: newId('staffBadge'),
      schoolId: a.school.id,
      userId: a.teacher.id,
      code: '0042',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(staffBadges).values(badge))).toBe('no error');
    expect(
      await run((tx) => tx.insert(staffBadges).values({ ...badge, id: newId('staffBadge') })),
    ).toMatch(/staff_badges_code_idx/);
    // Another school uses its own codes.
    expect(
      await run(
        (tx) =>
          tx.insert(staffBadges).values({
            ...badge,
            id: newId('staffBadge'),
            schoolId: b.school.id,
            userId: b.teacher.id,
            recordedBy: b.teacher.id,
          }),
        () => b,
      ),
    ).toBe('no error');
  });

  it('points a closing and a rest request only at the hour bank of the same school', async () => {
    const entry = {
      id: newId('hourBankEntry'),
      schoolId: b.school.id,
      teacherId: b.teacher.id,
      date: '2026-10-31',
      kind: 'recovered' as const,
      minutes: 60,
      recordedBy: b.teacher.id,
    };
    expect(
      await run(
        (tx) => tx.insert(hourBankEntries).values(entry),
        () => b,
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(staffAttendanceClosings).values({
          id: newId('staffAttendanceClosing'),
          schoolId: a.school.id,
          userId: a.teacher.id,
          month: '2026-10',
          expectedMinutes: 432,
          workedMinutes: 492,
          lateMinutes: 0,
          owedMinutes: 0,
          overtimeMinutes: 60,
          overtimeEntryId: entry.id,
          closedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/staff_attendance_closings_overtime_fk/);
    const rest = {
      id: newId('staffRestRequest'),
      schoolId: a.school.id,
      applicantId: a.teacher.id,
      date: '2026-11-20',
      minutes: 60,
    };
    expect(await run((tx) => tx.insert(staffRestRequests).values(rest))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(staffRestRequests)
          .set({ status: 'approved', decidedBy: a.teacher.id, decidedAt: new Date() })
          .where(eq(staffRestRequests.id, rest.id)),
      ),
    ).toMatch(/staff_rest_requests_hour_bank_check/);
  });

  it('lets the school change its choices on presence', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            staffClockRecording: 'paper',
            staffToleranceMinutes: 5,
            staffOvertimeMinimumMinutes: 15,
            staffOvertimeBlockMinutes: 15,
            staffOffClosureKinds: ['local_holiday', 'school_closure'],
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ staffClockRecording: 'fax' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_staff_attendance_check/);
  });
});
