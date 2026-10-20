import { describe, expect, it } from 'vitest';
import { type BookingRequest, bookingDecision, overlaps } from './meetings';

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
