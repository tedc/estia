import type { AttendanceKind, OutOfClassKind } from './vocabulary';

/**
 * Where a student is in a given hour, from the acts of that day: the roll call of the hour shows
 * it, and the evacuation list keeps only who is in the room. Slots: a late entry's slot is the
 * first hour attended, an early exit's slot is the first hour missed (packages/domain/src/clock.ts).
 */
export interface DayEvent {
  kind: AttendanceKind;
  slot: number | null;
  /** Minutes after midnight, when known. */
  clock: number | null;
}

export interface OutOfClassSpan {
  fromSlot: number;
  toSlot: number;
  kind: OutOfClassKind;
}

export interface PresenceInput {
  events: readonly DayEvent[];
  outOfClass: readonly OutOfClassSpan[];
}

/** The moment asked about: an hour, and the clock time when it is "now" or a given time. */
export interface Moment {
  slot: number;
  clock: number | null;
}

export type Presence =
  | { status: 'present' }
  | { status: 'absent' }
  | { status: 'not_yet_entered' }
  | { status: 'exited' }
  | { status: 'out_of_class'; activity: OutOfClassKind };

/**
 * The student's presence at a moment. A full-day or hourly absence wins; then a late entry not
 * yet happened, an early exit already happened (by clock time when both are known, else by hour);
 * then an activity out of class. Out of class is still present for the register: it costs no
 * minutes for the validity of the year.
 */
export function presenceAt(input: PresenceInput, at: Moment): Presence {
  const { events } = input;
  if (events.some((e) => e.kind === 'absence')) return { status: 'absent' };
  if (events.some((e) => e.kind === 'hourly_absence' && e.slot === at.slot))
    return { status: 'absent' };
  for (const e of events) {
    if (e.kind === 'late_entry' && happensAfter(e, at)) return { status: 'not_yet_entered' };
    if (e.kind === 'early_exit' && !happensAfter(e, at)) return { status: 'exited' };
  }
  const away = input.outOfClass.find((o) => o.fromSlot <= at.slot && at.slot <= o.toSlot);
  if (away) return { status: 'out_of_class', activity: away.kind };
  return { status: 'present' };
}

/**
 * The event is still to come at the moment. By clock time when both are known; otherwise by
 * hour: a late entry in slot s has happened from hour s, an early exit from slot s has happened
 * in hour s. An event with neither is taken as already happened.
 */
function happensAfter(event: DayEvent, at: Moment): boolean {
  if (event.clock !== null && at.clock !== null) return event.clock > at.clock;
  if (event.slot !== null) return event.slot > at.slot;
  return false;
}

/** Hours of an out-of-class span are valid: between 1 and 12, in order. */
export function checkSlotSpan(fromSlot: number, toSlot: number): boolean {
  return (
    Number.isInteger(fromSlot) &&
    Number.isInteger(toSlot) &&
    1 <= fromSlot &&
    fromSlot <= toSlot &&
    toSlot <= 12
  );
}
