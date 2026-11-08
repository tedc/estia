import { describe, expect, it } from 'vitest';
import {
  type BookingRequest,
  bookingDecision,
  DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER,
  DEFAULT_MEETING_REMINDER,
  isMeetingLink,
  italianInstant,
  meetingBlocks,
  meetingReminderAt,
  overlaps,
  recurringSlots,
} from './meetings';

const at = (time: string) => new Date(`2026-11-05T${time}:00+01:00`);
const NOW = new Date('2026-11-01T09:00:00+01:00');

describe('overlaps', () => {
  it('detects slots that share time', () => {
    expect(
      overlaps(
        { startsAt: at('10:00'), durationMinutes: 15 },
        { startsAt: at('10:10'), durationMinutes: 15 },
      ),
    ).toBe(true);
    expect(
      overlaps(
        { startsAt: at('10:00'), durationMinutes: 60 },
        { startsAt: at('10:15'), durationMinutes: 10 },
      ),
    ).toBe(true);
  });

  it('lets back-to-back slots be', () => {
    expect(
      overlaps(
        { startsAt: at('10:00'), durationMinutes: 15 },
        { startsAt: at('10:15'), durationMinutes: 15 },
      ),
    ).toBe(false);
  });
});

describe('bookingDecision', () => {
  const request = (overrides: Partial<BookingRequest> = {}): BookingRequest => ({
    slot: { startsAt: at('10:00'), durationMinutes: 10, capacity: 2, cancelled: false },
    bookedCount: 0,
    studentAlreadyBooked: false,
    guardianBookings: [],
    now: NOW,
    ...overrides,
  });

  it('books a free slot in the future', () => {
    expect(bookingDecision(request())).toEqual({ ok: true });
    expect(bookingDecision(request({ bookedCount: 1 }))).toEqual({ ok: true });
  });

  it.each([
    [
      { slot: { startsAt: at('10:00'), durationMinutes: 10, capacity: 2, cancelled: true } },
      'slot_cancelled',
    ],
    [{ now: at('10:00') }, 'slot_in_past'],
    [{ studentAlreadyBooked: true }, 'already_booked'],
    [{ bookedCount: 2 }, 'slot_full'],
    [{ guardianBookings: [{ startsAt: at('09:55'), durationMinutes: 10 }] }, 'booking_overlaps'],
  ] as const)('refuses %o with %s', (overrides, reason) => {
    expect(bookingDecision(request(overrides as Partial<BookingRequest>))).toEqual({
      ok: false,
      reason,
    });
  });

  it('lets the guardian book right after another meeting', () => {
    expect(
      bookingDecision(
        request({ guardianBookings: [{ startsAt: at('09:50'), durationMinutes: 10 }] }),
      ),
    ).toEqual({ ok: true });
  });
});

describe('recurringSlots', () => {
  it('cuts every Tuesday 10-11 into 10-minute blocks, skipping closed days', () => {
    const slots = recurringSlots(
      {
        weekday: 2,
        from: 600,
        to: 660,
        blockMinutes: 10,
        startsOn: '2026-10-19',
        until: '2026-11-04',
      },
      (d) => d !== '2026-10-27',
    );
    expect([...new Set(slots.map((s) => s.date))]).toEqual(['2026-10-20', '2026-11-03']);
    expect(slots.filter((s) => s.date === '2026-10-20').map((s) => s.start)).toEqual([
      600, 610, 620, 630, 640, 650,
    ]);
  });

  it('gives Italian local times as instants, summer and winter', () => {
    expect(italianInstant('2026-10-20', 600)).toBe('2026-10-20T08:00:00.000Z');
    expect(italianInstant('2026-11-03', 600)).toBe('2026-11-03T09:00:00.000Z');
  });
});

describe('general meetings', () => {
  it('cuts the afternoon into blocks that end in time', () => {
    expect(meetingBlocks(900, 960, 15)).toEqual([900, 915, 930, 945]);
    expect(meetingBlocks(900, 950, 15)).toEqual([900, 915, 930]);
  });

  const afternoon = (sameTeacherBookings: number, blocksPerTeacher: number) =>
    bookingDecision({
      slot: {
        startsAt: new Date('2030-01-01T15:00:00Z'),
        durationMinutes: 10,
        capacity: 1,
        cancelled: false,
      },
      bookedCount: 0,
      studentAlreadyBooked: false,
      guardianBookings: [],
      meetingDay: { sameTeacherBookings, blocksPerTeacher },
      now: new Date('2029-12-01T00:00:00Z'),
    });

  it('refuses a second block with the same teacher that afternoon, by default', () => {
    expect(afternoon(0, DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER)).toEqual({ ok: true });
    expect(afternoon(1, DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER)).toEqual({
      ok: false,
      reason: 'one_per_teacher',
    });
  });

  it('allows as many blocks per teacher as the school chooses', () => {
    expect(afternoon(1, 2)).toEqual({ ok: true });
    expect(afternoon(2, 2)).toEqual({ ok: false, reason: 'one_per_teacher' });
  });
});

describe('online meetings and reminders (MEE-3)', () => {
  const meeting = new Date('2026-11-05T17:00:00+01:00');

  it('reminds the day before at the school time, by default', () => {
    expect(meetingReminderAt(meeting, DEFAULT_MEETING_REMINDER, NOW)?.toISOString()).toBe(
      '2026-11-04T17:00:00.000Z',
    );
  });

  it('follows the school choice: days before and time, or no reminder', () => {
    expect(meetingReminderAt(meeting, { daysBefore: 2, time: '09:30' }, NOW)?.toISOString()).toBe(
      '2026-11-03T08:30:00.000Z',
    );
    expect(meetingReminderAt(meeting, { daysBefore: 0, time: '08:00' }, NOW)?.toISOString()).toBe(
      '2026-11-05T07:00:00.000Z',
    );
    expect(meetingReminderAt(meeting, { daysBefore: null, time: '18:00' }, NOW)).toBeNull();
  });

  it('sends at once when the moment has passed, never after the start', () => {
    const late = new Date('2026-11-04T20:00:00+01:00');
    expect(meetingReminderAt(meeting, DEFAULT_MEETING_REMINDER, late)).toEqual(late);
    expect(meetingReminderAt(meeting, { daysBefore: 0, time: '18:00' }, NOW)).toBeNull();
    expect(meetingReminderAt(meeting, DEFAULT_MEETING_REMINDER, meeting)).toBeNull();
    expect(meetingReminderAt(meeting, { daysBefore: 1, time: '25:00' }, NOW)).toBeNull();
  });

  it('accepts only https links without credentials', () => {
    expect(isMeetingLink('https://meet.example.test/stanza-1')).toBe(true);
    expect(isMeetingLink('http://meet.example.test/stanza-1')).toBe(false);
    expect(isMeetingLink('https://utente:segreto@meet.example.test/x')).toBe(false);
    expect(isMeetingLink('javascript:alert(1)')).toBe(false);
    expect(isMeetingLink('non un indirizzo')).toBe(false);
  });
});
