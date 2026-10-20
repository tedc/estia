/**
 * Clock times of the school day. A late entry or an early exit happens at a clock time; with the
 * class's hours of that day (timetable slot + the school's bell times) the missed minutes and the
 * hour it falls in follow from it, instead of being typed by hand.
 */

/** Minutes after midnight of "HH:MM" (or "HH:MM:SS", as Postgres returns it); null if invalid. */
export function parseClock(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** "HH:MM" of minutes after midnight. */
export function formatClock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** One hour of a class's day: its slot and when it starts and ends (minutes after midnight). */
export interface DayHour {
  slot: number;
  start: number;
  end: number;
}

/** A slot of the school's bell schedule (orario delle ore). */
export interface BellTime {
  slot: number;
  start: number;
  end: number;
}

/**
 * The hours a class has on a day: its timetable slots that day, placed at the school's bell
 * times; an hour lasts as the timetable says, from the bell. A slot without a bell time makes the
 * day unknown (`null`): better no number than a wrong one.
 */
export function classDayHours(
  timetable: readonly { slot: number; durationMinutes: number }[],
  bells: readonly BellTime[],
): DayHour[] | null {
  if (timetable.length === 0) return null;
  const bySlot = new Map<number, number>();
  for (const e of timetable)
    bySlot.set(e.slot, Math.max(bySlot.get(e.slot) ?? 0, e.durationMinutes));
  const hours: DayHour[] = [];
  for (const [slot, duration] of [...bySlot.entries()].sort((x, y) => x[0] - y[0])) {
    const bell = bells.find((b) => b.slot === slot);
    if (!bell) return null;
    hours.push({ slot, start: bell.start, end: bell.start + duration });
  }
  return hours;
}

const overlap = (a: number, b: number, c: number, d: number) =>
  Math.max(0, Math.min(b, d) - Math.max(a, c));

/**
 * Lesson minutes missed by entering late at `clock` (the hours before it) or leaving early at
 * `clock` (the hours after it). Zero when the clock is outside the lessons.
 */
export function missedMinutes(
  kind: 'late_entry' | 'early_exit',
  clock: number,
  hours: readonly DayHour[],
): number {
  return hours.reduce(
    (sum, h) =>
      sum +
      (kind === 'late_entry'
        ? overlap(h.start, h.end, Number.NEGATIVE_INFINITY, clock)
        : overlap(h.start, h.end, clock, Number.POSITIVE_INFINITY)),
    0,
  );
}

/**
 * The hour a clock time falls in: the hour under way, or else the next one. For a late entry it
 * is the first hour the student attends (in part); for an early exit the first hour they miss
 * (in part). `null` after the last hour.
 */
export function slotAtClock(clock: number, hours: readonly DayHour[]): number | null {
  const current = hours.find((h) => h.start <= clock && clock < h.end);
  if (current) return current.slot;
  return hours.find((h) => h.start > clock)?.slot ?? null;
}

/**
 * The hour a class is in at a clock time, for the evacuation list: the hour under way, or during
 * a break the hour just ended (the class is still together). `null` before the first bell and
 * after the last: there is no class in the room to evacuate.
 */
export function slotAtMoment(clock: number, bells: readonly BellTime[]): number | null {
  const sorted = [...bells].sort((a, b) => a.start - b.start);
  const current = sorted.find((b) => b.start <= clock && clock < b.end);
  if (current) return current.slot;
  const previous = sorted.filter((b) => b.end <= clock).at(-1);
  const next = sorted.find((b) => b.start > clock);
  return previous && next ? previous.slot : null;
}
