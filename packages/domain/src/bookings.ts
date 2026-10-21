/**
 * Bookings of rooms and resources (laboratories, gym, devices). Overlaps are refused by the
 * database (an exclusion constraint); these rules check the request itself.
 */

/** The longest booking: a school day. A parameter. */
export const DEFAULT_MAX_BOOKING_MINUTES = 8 * 60;

export type BookingCheck =
  | { ok: true }
  | { ok: false; reason: 'ends_before_start' | 'in_the_past' | 'too_long' };

export function checkResourceBooking(input: {
  startsAt: Date;
  endsAt: Date;
  now: Date;
  maxMinutes?: number;
}): BookingCheck {
  if (input.endsAt.getTime() <= input.startsAt.getTime())
    return { ok: false, reason: 'ends_before_start' };
  if (input.startsAt.getTime() < input.now.getTime()) return { ok: false, reason: 'in_the_past' };
  const minutes = (input.endsAt.getTime() - input.startsAt.getTime()) / 60_000;
  if (minutes > (input.maxMinutes ?? DEFAULT_MAX_BOOKING_MINUTES))
    return { ok: false, reason: 'too_long' };
  return { ok: true };
}

/** Two half-open intervals [start, end) overlap. */
export function intervalsOverlap(
  a: { startsAt: Date; endsAt: Date },
  b: { startsAt: Date; endsAt: Date },
): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && b.startsAt.getTime() < a.endsAt.getTime();
}
