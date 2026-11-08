import { parseClock } from './clock';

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
  /**
   * On a general meeting afternoon (colloqui generali): the student's standing bookings with the
   * same teacher that afternoon, and how many the afternoon allows (the school's choice, one by
   * default). Absent for ordinary reception hours, where two blocks in a row are fine.
   */
  meetingDay?: { sameTeacherBookings: number; blocksPerTeacher: number };
  now: Date;
}

export type BookingRefusal =
  | 'slot_cancelled'
  | 'slot_in_past'
  | 'already_booked'
  | 'slot_full'
  | 'booking_overlaps'
  | 'one_per_teacher';

/**
 * How many blocks with the same teacher a family may book for one child on a general meeting
 * afternoon, until the school chooses otherwise (`schools.meeting_day_blocks_per_teacher`).
 */
export const DEFAULT_MEETING_DAY_BLOCKS_PER_TEACHER = 1;
/** The most a school may allow: more than this is a reception hour, not a general afternoon. */
export const MAX_MEETING_DAY_BLOCKS_PER_TEACHER = 10;

export type BookingDecision = { ok: true } | { ok: false; reason: BookingRefusal };

export function bookingDecision(request: BookingRequest): BookingDecision {
  const { slot } = request;
  if (slot.cancelled) return { ok: false, reason: 'slot_cancelled' };
  if (slot.startsAt.getTime() <= request.now.getTime())
    return { ok: false, reason: 'slot_in_past' };
  if (request.studentAlreadyBooked) return { ok: false, reason: 'already_booked' };
  if (
    request.meetingDay &&
    request.meetingDay.sameTeacherBookings >= request.meetingDay.blocksPerTeacher
  )
    return { ok: false, reason: 'one_per_teacher' };
  if (request.bookedCount >= slot.capacity) return { ok: false, reason: 'slot_full' };
  if (request.guardianBookings.some((other) => overlaps(other, slot)))
    return { ok: false, reason: 'booking_overlaps' };
  return { ok: true };
}

/** A weekly reception hour: «ogni martedì 10-11 a blocchi di 10 minuti», from a day until another. */
export interface RecurringSlots {
  /** ISO weekday, 1 = Monday. */
  weekday: number;
  /** Minutes after midnight. */
  from: number;
  to: number;
  blockMinutes: number;
  startsOn: string;
  until: string;
}

/**
 * The slots of a weekly reception hour: every `weekday` between the dates on which `isOpen`
 * says the school is open, cut into blocks that end by `to`. Dates and clock minutes, local time.
 */
export function recurringSlots(
  rule: RecurringSlots,
  isOpen: (date: string) => boolean,
): { date: string; start: number }[] {
  const result: { date: string; start: number }[] = [];
  if (rule.blockMinutes <= 0 || rule.from >= rule.to) return result;
  for (let d = rule.startsOn; d <= rule.until; d = addDaysIso(d, 1)) {
    if (isoWeekdayOf(d) !== rule.weekday || !isOpen(d)) continue;
    for (let t = rule.from; t + rule.blockMinutes <= rule.to; t += rule.blockMinutes)
      result.push({ date: d, start: t });
  }
  return result;
}

/** The instant of a local date and clock time in Italy (CET/CEST), as ISO 8601 UTC. */
export function italianInstant(date: string, minutes: number): string {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  const asUtc = Date.parse(`${date}T${hh}:${mm}:00Z`);
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const local = format.format(new Date(guess)).replace(', ', 'T');
    guess += asUtc - Date.parse(`${local}:00Z`);
  }
  return new Date(guess).toISOString();
}

function addDaysIso(date: string, days: number): string {
  return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

function isoWeekdayOf(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/**
 * A general meeting afternoon (colloqui generali): the same hours cut into blocks for every
 * teacher, local clock minutes. Returns the start of each block.
 */
export function meetingBlocks(from: number, to: number, blockMinutes: number): number[] {
  const starts: number[] = [];
  if (blockMinutes <= 0) return starts;
  for (let t = from; t + blockMinutes <= to; t += blockMinutes) starts.push(t);
  return starts;
}

/**
 * When the families are reminded of a booked meeting (MEE-3), as the school decides: a number of
 * days before the day of the meeting (0 = the same day, `null` = no reminder) at a local clock
 * time (`HH:MM`).
 */
export interface MeetingReminderRule {
  daysBefore: number | null;
  time: string;
}

/** The register's suggestion: the day before at 18:00. The school changes it. */
export const DEFAULT_MEETING_REMINDER: MeetingReminderRule = { daysBefore: 1, time: '18:00' };

/**
 * The instant a reminder of a meeting is sent: `daysBefore` days before the local day of the
 * meeting, at the school's time. A reminder whose moment has already passed (a booking made late)
 * is sent at once while the meeting is still ahead; none when the school wants none, when the
 * meeting has started, or when the school's time falls after the start (same day, later hour).
 */
export function meetingReminderAt(
  startsAt: Date,
  rule: MeetingReminderRule,
  now: Date,
): Date | null {
  if (rule.daysBefore === null || startsAt.getTime() <= now.getTime()) return null;
  const clock = parseClock(rule.time);
  if (clock === null) return null;
  const day = addDaysIso(localDateOf(startsAt), -rule.daysBefore);
  const at = new Date(italianInstant(day, clock));
  if (at.getTime() >= startsAt.getTime()) return null;
  return at.getTime() > now.getTime() ? at : now;
}

/** Whether a link to an online meeting may be published: https only, with a host, no password. */
export function isMeetingLink(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && url.hostname !== '' && !url.username && !url.password;
}

function localDateOf(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(instant);
}
