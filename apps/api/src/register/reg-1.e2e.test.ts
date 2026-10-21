import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

// TASK REG-1: togli lo skip e fallo passare
/**
 * The school asks for the clock time and the authorisation of every late entry and early exit
 * (`requireClockTimes`, off by default so clients that do not send them keep working). With it
 * on, an event without them is refused; an absence needs neither.
 */
describe.skipIf(!HAS_TEST_DATABASE)('clock time and authorisation required (REG-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  const event = (kind: string, extra: Record<string, unknown> = {}) =>
    s.teacher.client.post('/attendance-events', {
      studentId: s.studentId,
      date: DAY,
      kind,
      ...extra,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    const posts = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    for (const slot of [1, 2, 3])
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: posts[0].id,
          weekday: isoWeekday(DAY),
          slot,
          validFrom: '2026-09-14',
        }),
      );
    for (const [slot, startsAt, endsAt] of [
      [1, '08:00', '09:00'],
      [2, '09:00', '10:00'],
      [3, '10:00', '11:00'],
    ] as const)
      await created(
        s.secretary.post('/slot-times', { slot, startsAt, endsAt, validFrom: '2026-09-14' }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('accepts events without clock time while the school does not require it', async () => {
    const settings = (await s.teacher.client.get('/school/register-settings')).json();
    expect(settings).toMatchObject({ requireClockTimes: false });
    await created(event('late_entry', { slot: 2, minutes: 60 }));
  });

  it.skip('is switched on by the presidenza only', async () => {
    expect(
      error(await s.teacher.client.post('/school/register-settings', { requireClockTimes: true })),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post('/school/register-settings', { requireClockTimes: true }));
  });

  it.skip('then refuses a late entry or an early exit without clock time or authorisation', async () => {
    expect(
      error(
        await event('late_entry', { slot: 2, minutes: 60, authorisation: { kind: 'teacher' } }),
      ),
    ).toEqual([400, 'clock_time_required']);
    expect(error(await event('early_exit', { clockTime: '10:30' }))).toEqual([
      400,
      'authorisation_required',
    ]);
    await created(event('early_exit', { clockTime: '10:30', authorisation: { kind: 'teacher' } }));
    // A whole-day absence needs neither.
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-22',
        kind: 'absence',
      }),
    );
  });
});
