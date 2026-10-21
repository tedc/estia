import { isoWeekday } from './timetable';
import type {
  AttendanceKind,
  OutOfClassKind,
  ReligionChoice,
  StandingPermissionKind,
} from './vocabulary';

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
  /** The student's choice about religion teaching for the year, if recorded. */
  religionChoice?: ReligionChoice | null;
  /** Suspended from lessons that day (allontanamento, not «con obbligo di frequenza»). */
  suspended?: boolean;
}

/** The moment asked about: an hour, and the clock time when it is "now" or a given time. */
export interface Moment {
  slot: number;
  clock: number | null;
  /** The hour is a Catholic religion lesson of the class. */
  religionHour?: boolean;
}

export type Presence =
  | { status: 'present' }
  | { status: 'absent' }
  | { status: 'suspended' }
  | { status: 'not_yet_entered' }
  | { status: 'exited' }
  | { status: 'out_of_class'; activity: OutOfClassKind }
  | { status: 'not_attending_religion'; choice: Exclude<ReligionChoice, 'catholic_religion'> };

/**
 * The student's presence at a moment. A full-day or hourly absence wins; then a late entry not
 * yet happened, an early exit already happened (by clock time when both are known, else by hour);
 * then, in a religion hour, a student who does not attend religion (elsewhere in the school, or
 * out of it); then an activity out of class. Out of class is still present for the register: it
 * costs no minutes for the validity of the year. No recorded choice: attends religion.
 */
export function presenceAt(input: PresenceInput, at: Moment): Presence {
  const { events } = input;
  // A suspension is not an absence to justify: the student is away by the school's decision.
  if (input.suspended) return { status: 'suspended' };
  if (events.some((e) => e.kind === 'absence')) return { status: 'absent' };
  if (events.some((e) => e.kind === 'hourly_absence' && e.slot === at.slot))
    return { status: 'absent' };
  for (const e of events) {
    if (e.kind === 'late_entry' && happensAfter(e, at)) return { status: 'not_yet_entered' };
    if (e.kind === 'early_exit' && !happensAfter(e, at)) return { status: 'exited' };
  }
  const choice = input.religionChoice;
  if (at.religionHour && choice && choice !== 'catholic_religion')
    return { status: 'not_attending_religion', choice };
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

/** A standing permission: a fixed clock time on some weekdays, between two dates. */
export interface StandingPermission {
  kind: StandingPermissionKind;
  /** ISO weekdays, 1 = Monday. */
  weekdays: readonly number[];
  startsOn: string;
  endsOn: string;
}

/** The permission applies on `date`: inside its dates, on one of its weekdays. */
export function permissionAppliesOn(permission: StandingPermission, date: string): boolean {
  return (
    permission.startsOn <= date &&
    date <= permission.endsOn &&
    permission.weekdays.includes(isoWeekday(date))
  );
}

/** Weekdays are 1–7, at least one, no repeats. */
export function checkWeekdays(weekdays: readonly number[]): boolean {
  return (
    weekdays.length > 0 &&
    new Set(weekdays).size === weekdays.length &&
    weekdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)
  );
}

/**
 * The evacuation list of a room: of the students enrolled, only those present in it at the
 * moment (not absent, not yet entered, not exited, not out of class, not away for religion).
 */
export function expectedInRoom<T extends { id: string }>(
  students: readonly T[],
  inputs: ReadonlyMap<string, PresenceInput>,
  at: Moment,
): { expected: T[]; away: { student: T; presence: Presence }[] } {
  const expected: T[] = [];
  const away: { student: T; presence: Presence }[] = [];
  for (const student of students) {
    const presence = presenceAt(inputs.get(student.id) ?? { events: [], outOfClass: [] }, at);
    if (presence.status === 'present') expected.push(student);
    else away.push({ student, presence });
  }
  return { expected, away };
}
