import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';
const SUNDAY = '2026-10-25';

/** Late entries and early exits: the clock time, who authorised them, minutes from the timetable. */
describe.skipIf(!HAS_TEST_DATABASE)('attendance with clock times, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vicePrincipal: Awaited<ReturnType<typeof addMember>>;
  const event = (kind: string, extra: Record<string, unknown> = {}) => ({
    studentId: s.studentId,
    date: DAY,
    kind,
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    for (const slot of [1, 2, 3]) {
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: posts[0].id,
          weekday: isoWeekday(DAY),
          slot,
          durationMinutes: 55,
          validFrom: '2026-09-14',
        }),
      );
    }
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the administration set the bell times, once per slot and day', async () => {
    const bell = (slot: number, startsAt: string, endsAt: string) => ({
      slot,
      startsAt,
      endsAt,
      validFrom: '2026-09-14',
    });
    await created(s.secretary.post('/slot-times', bell(1, '08:00', '08:55')));
    await created(s.secretary.post('/slot-times', bell(2, '08:55', '09:50')));
    await created(s.secretary.post('/slot-times', bell(3, '10:00', '10:55')));
    expect(error(await s.secretary.post('/slot-times', bell(3, '10:05', '11:00')))).toEqual([
      422,
      'slot_time_exists',
    ]);
    expect(error(await s.teacher.client.post('/slot-times', bell(4, '11:00', '11:55')))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.post('/slot-times', bell(4, '11:00', '10:00')))).toEqual([
      400,
      'validation_failed',
    ]);
    const bells = (await s.parent.client.get(`/slot-times?on=${DAY}`)).json();
    expect(bells.map((b: { slot: number; startsAt: string }) => [b.slot, b.startsAt])).toEqual([
      [1, '08:00'],
      [2, '08:55'],
      [3, '10:00'],
    ]);
  });

  it('derives minutes and hour of a late entry from the clock time', async () => {
    const id = await created(
      s.teacher.client.post(
        '/attendance-events',
        event('late_entry', { clockTime: '09:00', authorisation: { kind: 'teacher' } }),
      ),
    );
    const day = (
      await s.teacher.client.get(`/classes/${s.classId}/attendance?from=${DAY}&to=${DAY}`)
    ).json();
    expect(day.find((e: { id: string }) => e.id === id)).toMatchObject({
      minutes: 60,
      slot: 2,
      clockTime: '09:00',
      authorisation: { kind: 'teacher', by: s.teacher.userId },
    });
  });

  it('records an early exit asked by a guardian, and checks who authorises', async () => {
    expect(
      error(
        await s.teacher.client.post(
          '/attendance-events',
          event('early_exit', { clockTime: '10:30', authorisation: { kind: 'guardian_request' } }),
        ),
      ),
    ).toEqual([400, 'authoriser_required']);
    expect(
      error(
        await s.teacher.client.post(
          '/attendance-events',
          event('early_exit', {
            clockTime: '10:30',
            authorisation: { kind: 'guardian_request', by: s.otherTeacher.userId },
          }),
        ),
      ),
    ).toEqual([400, 'not_a_guardian']);
    expect(
      error(
        await s.teacher.client.post(
          '/attendance-events',
          event('early_exit', {
            clockTime: '10:30',
            authorisation: { kind: 'admin', by: s.teacher.userId },
          }),
        ),
      ),
    ).toEqual([400, 'authoriser_not_admin']);
    const id = await created(
      s.teacher.client.post(
        '/attendance-events',
        event('early_exit', {
          clockTime: '10:30',
          authorisation: { kind: 'guardian_request', by: s.parent.userId },
        }),
      ),
    );
    const day = (
      await s.teacher.client.get(`/classes/${s.classId}/attendance?from=${DAY}&to=${DAY}`)
    ).json();
    expect(day.find((e: { id: string }) => e.id === id)).toMatchObject({
      minutes: 25,
      slot: 3,
      authorisation: { kind: 'guardian_request', by: s.parent.userId },
    });
    await created(
      s.teacher.client.post(
        '/attendance-events',
        event('early_exit', {
          date: '2026-10-28',
          clockTime: '09:50',
          authorisation: { kind: 'admin', by: vicePrincipal.userId },
        }),
      ),
    );
  });

  it('asks for minutes when the timetable cannot give them, and keeps clock times to their kinds', async () => {
    expect(
      error(
        await s.teacher.client.post(
          '/attendance-events',
          event('late_entry', { date: SUNDAY, clockTime: '09:00' }),
        ),
      ),
    ).toEqual([400, 'minutes_required']);
    await created(
      s.teacher.client.post(
        '/attendance-events',
        event('late_entry', { date: SUNDAY, clockTime: '09:00', minutes: 50 }),
      ),
    );
    expect(
      error(
        await s.teacher.client.post('/attendance-events', event('absence', { clockTime: '08:00' })),
      ),
    ).toEqual([400, 'clock_time_not_allowed']);
    expect(
      error(
        await s.teacher.client.post(
          '/attendance-events',
          event('hourly_absence', { minutes: 55, slot: 1, authorisation: { kind: 'teacher' } }),
        ),
      ),
    ).toEqual([400, 'authorisation_not_allowed']);
  });
});
