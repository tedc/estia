/**
 * The weekly timetable (orario) of a class: which teaching post is in which hour of which
 * weekday, between two dates. From it: the hours a teacher has to sign today, and the annual
 * timetable (monte ore) on which the validity of the year is computed.
 */
export interface TimetableEntry {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: number;
  /** Hour of the school day (1 = first hour). */
  slot: number;
  durationMinutes: number;
  validFrom: string;
  /** Inclusive; `null` = until further notice. */
  validTo: string | null;
}

/**
 * Teaching weeks in a year for the annual timetable: the national ordinamenti define annual
 * hours as weekly hours × 33 (e.g. DPR 89/2010 for licei). A parameter, not a constant.
 */
export const DEFAULT_TEACHING_WEEKS = 33;

/** ISO weekday of a YYYY-MM-DD date: 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const day = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== date) {
    throw new RangeError(`expected a YYYY-MM-DD date, got ${date}`);
  }
  return ((day.getUTCDay() + 6) % 7) + 1;
}

export function isValidOn(
  entry: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
  date: string,
): boolean {
  return entry.validFrom <= date && (entry.validTo === null || entry.validTo >= date);
}

/** Entries that apply on `date`: valid then, and on its weekday. */
export function entriesOn<T extends TimetableEntry>(entries: readonly T[], date: string): T[] {
  const weekday = isoWeekday(date);
  return entries.filter((e) => e.weekday === weekday && isValidOn(e, date));
}

/** Two validity ranges share at least one day. */
export function rangesOverlap(
  a: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
  b: Pick<TimetableEntry, 'validFrom' | 'validTo'>,
): boolean {
  return (
    (a.validTo === null || a.validTo >= b.validFrom) &&
    (b.validTo === null || b.validTo >= a.validFrom)
  );
}

/**
 * Minutes of lesson a class has in a week. Co-teaching puts two entries in the same hour: the
 * class has that hour once, so entries are counted once per weekday and slot.
 */
export function weeklyMinutes(entries: readonly TimetableEntry[]): number {
  const hours = new Map<string, number>();
  for (const e of entries) {
    const key = `${e.weekday}|${e.slot}`;
    hours.set(key, Math.max(hours.get(key) ?? 0, e.durationMinutes));
  }
  return [...hours.values()].reduce((sum, minutes) => sum + minutes, 0);
}

/**
 * Annual timetable (monte ore annuale) from the timetable valid on `on`; `null` when there is no
 * timetable then, so the caller falls back to a number entered by the school.
 */
export function annualMinutesFromTimetable(
  entries: readonly TimetableEntry[],
  on: string,
  weeks: number = DEFAULT_TEACHING_WEEKS,
): number | null {
  const valid = entries.filter((e) => isValidOn(e, on));
  if (valid.length === 0) return null;
  return weeklyMinutes(valid) * weeks;
}
