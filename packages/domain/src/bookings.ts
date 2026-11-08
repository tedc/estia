/**
 * Bookings of rooms and resources (laboratories, gym, devices). Overlaps are refused by the
 * database (an exclusion constraint); these rules check the request itself, repeat it every week
 * and say whether a lesson of the timetable already uses the resource. Every limit is the
 * school's choice (`BookingRules`), with the values below as the starting point.
 */
import { italianInstant } from './meetings';

/** The longest booking: a school day. A parameter. */
export const DEFAULT_MAX_BOOKING_MINUTES = 8 * 60;

/** Who approves the bookings of a resource that needs approval. */
export const BOOKING_APPROVERS = ['office', 'presidenza'] as const;
export type BookingApprovers = (typeof BOOKING_APPROVERS)[number];

/** The school's rules for bookings: each one a choice of the school, these the defaults. */
export interface BookingRules {
  /** The longest booking, in minutes. */
  maxMinutes: number;
  /** The most weeks a weekly booking may span, the first one included. */
  maxRepeatWeeks: number;
  /** A lesson of the timetable in a resource makes it not bookable in that hour. */
  timetableBlocks: boolean;
  /**
   * When the bell time of the lesson's hour is not known (no bell schedule), the lesson takes the
   * whole day of the resource: better refused than double-booked. Off: such lessons are ignored.
   */
  unknownBellBlocksDay: boolean;
  /** Who approves the bookings of a resource that needs approval. */
  approvers: BookingApprovers;
}

export const DEFAULT_BOOKING_RULES: BookingRules = {
  maxMinutes: DEFAULT_MAX_BOOKING_MINUTES,
  maxRepeatWeeks: 40,
  timetableBlocks: true,
  unknownBellBlocksDay: true,
  approvers: 'office',
};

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

/** The local date (Italy) of an instant, `YYYY-MM-DD`. */
export function italianDateOf(instant: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(instant);
}

/** The local clock (Italy) of an instant, in minutes after midnight. */
export function italianMinutesOf(instant: Date): number {
  const [hh, mm] = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
    .format(instant)
    .split(':')
    .map(Number);
  return (hh ?? 0) * 60 + (mm ?? 0);
}

const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export type WeeklyBookings =
  | { ok: true; occurrences: { startsAt: Date; endsAt: Date }[] }
  | { ok: false; reason: 'until_before_start' | 'too_many_repeats' };

/**
 * A booking repeated every week, same local clock time, from its own day to `until` (included).
 * Local time in Italy: across the change to summer time the hour stays the same on the clock.
 */
export function weeklyBookings(
  first: { startsAt: Date; endsAt: Date },
  until: string,
  maxWeeks: number,
): WeeklyBookings {
  const startDate = italianDateOf(first.startsAt);
  if (until < startDate) return { ok: false, reason: 'until_before_start' };
  const weeks = Math.floor(daysBetween(startDate, until) / 7) + 1;
  if (weeks > maxWeeks) return { ok: false, reason: 'too_many_repeats' };
  const startMinutes = italianMinutesOf(first.startsAt);
  const endMinutes = italianMinutesOf(first.endsAt);
  const endDayOffset = daysBetween(startDate, italianDateOf(first.endsAt));
  const occurrences = Array.from({ length: weeks }, (_, k) => {
    const date = addDays(startDate, 7 * k);
    return {
      startsAt: new Date(italianInstant(date, startMinutes)),
      endsAt: new Date(italianInstant(addDays(date, endDayOffset), endMinutes)),
    };
  });
  return { ok: true, occurrences };
}

/** The local dates (Italy) a booking touches, first to last. */
export function bookingDates(booking: { startsAt: Date; endsAt: Date }): string[] {
  const first = italianDateOf(booking.startsAt);
  // The end is excluded: a booking up to midnight does not touch the next day.
  const last = italianDateOf(new Date(booking.endsAt.getTime() - 1));
  const dates: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) dates.push(d);
  return dates;
}

/**
 * An hour of a lesson held in the resource, on a local date: `start` is the clock minute of its
 * bell, `null` when the school has no bell time for that hour.
 */
export interface LessonInResource {
  date: string;
  slot: number;
  start: number | null;
  durationMinutes: number;
}

/**
 * The first lesson of the timetable that takes the resource during the booking, or `null`. A
 * lesson without a bell time takes the whole day when the school says so (`unknownBellBlocksDay`).
 */
export function lessonInTheWay(
  booking: { startsAt: Date; endsAt: Date },
  lessons: readonly LessonInResource[],
  rules: Pick<BookingRules, 'timetableBlocks' | 'unknownBellBlocksDay'>,
): LessonInResource | null {
  if (!rules.timetableBlocks) return null;
  for (const lesson of lessons) {
    let hour: { startsAt: Date; endsAt: Date };
    if (lesson.start === null) {
      if (!rules.unknownBellBlocksDay) continue;
      hour = {
        startsAt: new Date(italianInstant(lesson.date, 0)),
        endsAt: new Date(italianInstant(addDays(lesson.date, 1), 0)),
      };
    } else {
      const startsAt = new Date(italianInstant(lesson.date, lesson.start));
      hour = { startsAt, endsAt: new Date(startsAt.getTime() + lesson.durationMinutes * 60_000) };
    }
    if (intervalsOverlap(booking, hour)) return lesson;
  }
  return null;
}
