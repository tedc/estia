import { describe, expect, it } from 'vitest';
import {
  bookingDates,
  checkResourceBooking,
  DEFAULT_BOOKING_RULES,
  intervalsOverlap,
  lessonInTheWay,
  weeklyBookings,
} from './bookings';

const at = (time: string) => new Date(`2026-11-05T${time}:00Z`);

describe('checkResourceBooking', () => {
  const now = new Date('2026-10-21T10:00:00Z');
  it('wants a future interval in order, not longer than a day', () => {
    expect(checkResourceBooking({ startsAt: at('08:00'), endsAt: at('10:00'), now })).toEqual({
      ok: true,
    });
    expect(checkResourceBooking({ startsAt: at('10:00'), endsAt: at('10:00'), now })).toMatchObject(
      {
        reason: 'ends_before_start',
      },
    );
    expect(
      checkResourceBooking({
        startsAt: new Date('2026-10-20T08:00:00Z'),
        endsAt: new Date('2026-10-20T09:00:00Z'),
        now,
      }),
    ).toMatchObject({ reason: 'in_the_past' });
    expect(checkResourceBooking({ startsAt: at('07:00'), endsAt: at('16:00'), now })).toMatchObject(
      {
        reason: 'too_long',
      },
    );
  });
});

describe('intervalsOverlap', () => {
  it('treats touching intervals as free', () => {
    expect(
      intervalsOverlap(
        { startsAt: at('08:00'), endsAt: at('09:00') },
        { startsAt: at('09:00'), endsAt: at('10:00') },
      ),
    ).toBe(false);
    expect(
      intervalsOverlap(
        { startsAt: at('08:00'), endsAt: at('09:30') },
        { startsAt: at('09:00'), endsAt: at('10:00') },
      ),
    ).toBe(true);
  });
});

describe('weeklyBookings', () => {
  const first = {
    startsAt: new Date('2027-03-16T09:00:00Z'), // Tuesday 10:00 in Rome (CET)
    endsAt: new Date('2027-03-16T10:00:00Z'),
  };
  it('repeats every week to the last date, keeping the clock across summer time', () => {
    const result = weeklyBookings(first, '2027-04-06', 40);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.occurrences.map((o) => o.startsAt.toISOString())).toEqual([
      '2027-03-16T09:00:00.000Z',
      '2027-03-23T09:00:00.000Z',
      // 28 March: summer time, 10:00 in Rome is 08:00 UTC.
      '2027-03-30T08:00:00.000Z',
      '2027-04-06T08:00:00.000Z',
    ]);
    expect(result.occurrences[3]?.endsAt.toISOString()).toBe('2027-04-06T09:00:00.000Z');
  });
  it('refuses an end before the first day and more weeks than the school allows', () => {
    expect(weeklyBookings(first, '2027-03-15', 40)).toEqual({
      ok: false,
      reason: 'until_before_start',
    });
    expect(weeklyBookings(first, '2027-04-06', 3)).toEqual({
      ok: false,
      reason: 'too_many_repeats',
    });
    expect(weeklyBookings(first, '2027-03-16', 1)).toMatchObject({ ok: true });
  });
});

describe('lessonInTheWay', () => {
  const booking = {
    startsAt: new Date('2026-11-17T07:30:00Z'), // 08:30 in Rome
    endsAt: new Date('2026-11-17T08:30:00Z'),
  };
  const lesson = { date: '2026-11-17', slot: 1, start: 8 * 60, durationMinutes: 60 };
  it('finds a lesson of the timetable in the same hour', () => {
    expect(lessonInTheWay(booking, [lesson], DEFAULT_BOOKING_RULES)).toEqual(lesson);
    expect(
      lessonInTheWay(booking, [{ ...lesson, start: 10 * 60 }], DEFAULT_BOOKING_RULES),
    ).toBeNull();
  });
  it('follows the school: lessons may not block, and unknown bells may take the day', () => {
    expect(
      lessonInTheWay(booking, [lesson], { ...DEFAULT_BOOKING_RULES, timetableBlocks: false }),
    ).toBeNull();
    const unknown = { ...lesson, start: null };
    expect(lessonInTheWay(booking, [unknown], DEFAULT_BOOKING_RULES)).toEqual(unknown);
    expect(
      lessonInTheWay(booking, [unknown], { ...DEFAULT_BOOKING_RULES, unknownBellBlocksDay: false }),
    ).toBeNull();
  });
});

describe('bookingDates', () => {
  it('lists the local days a booking touches, the end excluded', () => {
    expect(
      bookingDates({
        startsAt: new Date('2026-11-16T22:00:00Z'),
        endsAt: new Date('2026-11-17T23:00:00Z'),
      }),
    ).toEqual(['2026-11-16', '2026-11-17']);
  });
});
