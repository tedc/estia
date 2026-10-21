import { isoWeekday, type TimetableEntry, weeklyMinutes } from './timetable';
import type { CalendarClosureKind } from './vocabulary';

/**
 * The school calendar: which days are lesson days. National holidays come from the law and are
 * computed, never typed; regional holidays, the vacations of the regional calendar, the days the
 * school council closes the school and extraordinary suspensions (elections, weather alerts) are
 * closures entered by the school, for the whole school, one campus (plesso) or one class.
 */

export interface Holiday {
  date: string;
  name: string;
}

/**
 * The year from which 4 October (San Francesco d'Assisi) is again a national holiday
 * (L. 151/2025). A parameter of the rule, to be verified (docs/decisions.md).
 */
export const SAINT_FRANCIS_HOLIDAY_FROM = 2026;

/** Easter Sunday of a Gregorian year (Meeus/Jones/Butcher), `YYYY-MM-DD`. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * National holidays of a calendar year (L. 260/1949 and later amendments): the days when no
 * lessons are held anywhere in Italy. Sundays are not lesson days anyway.
 */
export function nationalHolidays(
  year: number,
  saintFrancisFrom: number = SAINT_FRANCIS_HOLIDAY_FROM,
): Holiday[] {
  const fixed: [string, string][] = [
    ['01-01', 'Capodanno'],
    ['01-06', 'Epifania'],
    ['04-25', 'Festa della Liberazione'],
    ['05-01', 'Festa del lavoro'],
    ['06-02', 'Festa della Repubblica'],
    ['08-15', 'Assunzione'],
    ['11-01', 'Ognissanti'],
    ['12-08', 'Immacolata Concezione'],
    ['12-25', 'Natale'],
    ['12-26', 'Santo Stefano'],
  ];
  if (year >= saintFrancisFrom) fixed.push(['10-04', "San Francesco d'Assisi"]);
  const easter = easterSunday(year);
  return [
    ...fixed.map(([day, name]) => ({ date: `${year}-${day}`, name })),
    { date: easter, name: 'Pasqua' },
    { date: addDays(easter, 1), name: "Lunedì dell'Angelo" },
  ].sort((x, y) => x.date.localeCompare(y.date));
}

/** National holidays between two dates, both inclusive. */
export function nationalHolidaysBetween(from: string, to: string): Holiday[] {
  const first = Number(from.slice(0, 4));
  const last = Number(to.slice(0, 4));
  const result: Holiday[] = [];
  for (let y = first; y <= last; y++)
    result.push(...nationalHolidays(y).filter((h) => h.date >= from && h.date <= to));
  return result;
}

export interface Closure {
  kind: CalendarClosureKind;
  startsOn: string;
  endsOn: string;
  /** Only this campus; `null` with `classGroupId` null = the whole school. */
  campusId: string | null;
  /** Only this class. */
  classGroupId: string | null;
  description: string;
}

/** Whether a closure concerns a class (of a campus). */
export function closureApplies(
  closure: Pick<Closure, 'campusId' | 'classGroupId'>,
  target: { classGroupId: string; campusId: string | null },
): boolean {
  if (closure.classGroupId !== null) return closure.classGroupId === target.classGroupId;
  if (closure.campusId !== null) return closure.campusId === target.campusId;
  return true;
}

/** ISO weekdays with lessons by default: Monday to Saturday (settimana lunga). */
export const DEFAULT_LESSON_WEEKDAYS: readonly number[] = [1, 2, 3, 4, 5, 6];

export interface LessonCalendar {
  /** First and last day of lessons (regional calendar); `null` = not set, the whole year counts. */
  lessonsStartOn: string | null;
  lessonsEndOn: string | null;
  /** The school year bounds, used when the lesson dates are not set. */
  yearStartsOn: string;
  yearEndsOn: string;
  weekdays: readonly number[];
  /** Closures that apply to the class (or school) the calendar is for. */
  closures: readonly Closure[];
  /**
   * Extra lesson days that apply (a recovery Saturday in a Monday–Friday school): lesson days
   * although not lesson weekdays. A national holiday or a closure still wins.
   */
  extraDays?: readonly { date: string; description: string }[];
}

export type DayStatus =
  | { lessonDay: true }
  | {
      lessonDay: false;
      reason: 'outside_lessons' | 'not_a_lesson_weekday' | 'national_holiday' | CalendarClosureKind;
      name: string | null;
    };

/** Whether `date` is a lesson day, and if not, why (the first reason that applies). */
export function dayStatus(calendar: LessonCalendar, date: string): DayStatus {
  const from = calendar.lessonsStartOn ?? calendar.yearStartsOn;
  const to = calendar.lessonsEndOn ?? calendar.yearEndsOn;
  if (date < from || date > to) return { lessonDay: false, reason: 'outside_lessons', name: null };
  const holiday = nationalHolidaysBetween(date, date)[0];
  if (holiday) return { lessonDay: false, reason: 'national_holiday', name: holiday.name };
  const closure = calendar.closures.find((c) => c.startsOn <= date && c.endsOn >= date);
  if (closure) return { lessonDay: false, reason: closure.kind, name: closure.description };
  if (calendar.extraDays?.some((d) => d.date === date)) return { lessonDay: true };
  if (!calendar.weekdays.includes(isoWeekday(date)))
    return { lessonDay: false, reason: 'not_a_lesson_weekday', name: null };
  return { lessonDay: true };
}

/** Lesson days between two dates, both inclusive. */
export function lessonDaysBetween(calendar: LessonCalendar, from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) if (dayStatus(calendar, d).lessonDay) days.push(d);
  return days;
}

/** All lesson days of the calendar, from the first to the last day of lessons. */
export function lessonDays(calendar: LessonCalendar): string[] {
  return lessonDaysBetween(
    calendar,
    calendar.lessonsStartOn ?? calendar.yearStartsOn,
    calendar.lessonsEndOn ?? calendar.yearEndsOn,
  );
}

/**
 * Annual timetable (monte ore) from the calendar: on each lesson day, the minutes of the weekly
 * timetable valid that day on that weekday (co-teaching counted once). `null` without a
 * timetable or without the lesson dates: the caller falls back to weekly minutes × 33.
 */
export function annualMinutesFromCalendar(
  entries: readonly TimetableEntry[],
  calendar: LessonCalendar,
): number | null {
  if (entries.length === 0 || !calendar.lessonsStartOn || !calendar.lessonsEndOn) return null;
  let total = 0;
  for (const day of lessonDays(calendar)) {
    const weekday = isoWeekday(day);
    total += weeklyMinutes(
      entries.filter(
        (e) =>
          e.weekday === weekday && e.validFrom <= day && (e.validTo === null || e.validTo >= day),
      ),
    );
  }
  return total;
}

export interface ClosureDraft {
  startsOn: string;
  endsOn: string;
  campusId: string | null;
  classGroupId: string | null;
}

export type ClosureCheck =
  | { ok: true }
  | { ok: false; reason: 'dates_out_of_order' | 'outside_school_year' | 'one_scope_only' };

/** Dates in order and inside the school year; a closure is for a campus or a class, not both. */
export function checkClosure(
  draft: ClosureDraft,
  year: { startsOn: string; endsOn: string },
): ClosureCheck {
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  if (draft.startsOn < year.startsOn || draft.endsOn > year.endsOn)
    return { ok: false, reason: 'outside_school_year' };
  if (draft.campusId !== null && draft.classGroupId !== null)
    return { ok: false, reason: 'one_scope_only' };
  return { ok: true };
}

/** `date` (YYYY-MM-DD) moved by a number of days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}
