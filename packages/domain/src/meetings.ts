/**
 * Parent-teacher meetings (colloqui): teachers publish time slots with a capacity, guardians
 * book them. A real booking, with its rules, instead of a free-text request.
 */
export interface TimeSlot {
  startsAt: Date;
  durationMinutes: number;
}

/** Half-open intervals: a slot ending at 10:00 does not overlap one starting at 10:00. */
export function overlaps(a: TimeSlot, b: TimeSlot): boolean {
  const aEnd = a.startsAt.getTime() + a.durationMinutes * 60_000;
  const bEnd = b.startsAt.getTime() + b.durationMinutes * 60_000;
  return a.startsAt.getTime() < bEnd && b.startsAt.getTime() < aEnd;
}

export interface BookingRequest {
  slot: TimeSlot & { capacity: number; cancelled: boolean };
  /** Standing bookings of the slot, by anyone. */
  bookedCount: number;
  /** The student already has a standing booking in this slot. */
  studentAlreadyBooked: boolean;
  /** The guardian's other standing bookings, to avoid being in two places at once. */
  guardianBookings: readonly TimeSlot[];
  now: Date;
}

export type BookingRefusal =
  | 'slot_cancelled'
  | 'slot_in_past'
  | 'already_booked'
  | 'slot_full'
  | 'booking_overlaps';

export type BookingDecision = { ok: true } | { ok: false; reason: BookingRefusal };

export function bookingDecision(request: BookingRequest): BookingDecision {
  const { slot } = request;
  if (slot.cancelled) return { ok: false, reason: 'slot_cancelled' };
  if (slot.startsAt.getTime() <= request.now.getTime())
    return { ok: false, reason: 'slot_in_past' };
  if (request.studentAlreadyBooked) return { ok: false, reason: 'already_booked' };
  if (request.bookedCount >= slot.capacity) return { ok: false, reason: 'slot_full' };
  if (request.guardianBookings.some((other) => overlaps(other, slot)))
    return { ok: false, reason: 'booking_overlaps' };
  return { ok: true };
}
