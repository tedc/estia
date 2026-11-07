/**
 * The data of the timetable generator (ORA-2): the school week of a year, the weekly load of a
 * teaching post, the hours a teacher is away and their wishes. Checked here before they are
 * stored, so the generator (ORA-1) never receives a week it cannot read.
 */

import type { SolverWeek } from './timetable-solver';

/** The timetable stores slots 1..12 (`timetable_entries`): morning and afternoon together. */
export const MAX_DAY_SLOTS = 12;

export interface TimetableWeekSettings {
  /** ISO weekdays: [1..5] for the short week, [1..6] with Saturday. */
  days: number[];
  morningSlots: number;
  /** Days with an afternoon, a subset of `days`; empty for a morning-only school. */
  afternoonDays: number[];
  afternoonSlots: number;
}

export type WeekSettingsProblem =
  | 'no_days'
  | 'bad_day'
  | 'duplicate_day'
  | 'bad_morning'
  | 'afternoon_outside_week'
  | 'afternoon_without_slots'
  | 'slots_without_afternoon'
  | 'too_many_slots';

const isWeekday = (d: number) => Number.isInteger(d) && d >= 1 && d <= 6;

/** The first problem of a school week, or null. */
export function weekSettingsProblem(s: TimetableWeekSettings): WeekSettingsProblem | null {
  if (s.days.length === 0) return 'no_days';
  if (!s.days.every(isWeekday)) return 'bad_day';
  if (new Set(s.days).size !== s.days.length) return 'duplicate_day';
  if (!Number.isInteger(s.morningSlots) || s.morningSlots < 1 || s.morningSlots > 8)
    return 'bad_morning';
  if (new Set(s.afternoonDays).size !== s.afternoonDays.length) return 'duplicate_day';
  if (!s.afternoonDays.every((d) => s.days.includes(d))) return 'afternoon_outside_week';
  if (s.afternoonDays.length > 0 && s.afternoonSlots < 1) return 'afternoon_without_slots';
  if (s.afternoonDays.length === 0 && s.afternoonSlots > 0) return 'slots_without_afternoon';
  if (s.morningSlots + s.afternoonSlots > MAX_DAY_SLOTS) return 'too_many_slots';
  return null;
}

/** The week as the generator reads it. */
export function solverWeekOf(s: TimetableWeekSettings): SolverWeek {
  const days = [...s.days].sort((a, b) => a - b);
  const afternoonDays = [...s.afternoonDays].sort((a, b) => a - b);
  return {
    days,
    morningSlots: s.morningSlots,
    ...(afternoonDays.length > 0
      ? { afternoon: { days: afternoonDays, slots: s.afternoonSlots } }
      : {}),
  };
}

/** The slots of a weekday in a school week: none when the school is closed that day. */
export function weekSlotsOf(s: TimetableWeekSettings, day: number): number {
  if (!s.days.includes(day)) return 0;
  return s.morningSlots + (s.afternoonDays.includes(day) ? s.afternoonSlots : 0);
}

export interface TeachingLoad {
  weeklyHours: number;
  /** Preferred consecutive hours: 1 single hours, 2 or 3 for a lab. */
  blockSize: number | null;
  maxPerDay: number | null;
}

export type TeachingLoadProblem = 'bad_hours' | 'bad_block' | 'bad_max_per_day' | 'block_over_max';

export function teachingLoadProblem(l: TeachingLoad): TeachingLoadProblem | null {
  if (!Number.isInteger(l.weeklyHours) || l.weeklyHours < 1 || l.weeklyHours > 40)
    return 'bad_hours';
  if (
    l.blockSize !== null &&
    (!Number.isInteger(l.blockSize) || l.blockSize < 1 || l.blockSize > 3)
  )
    return 'bad_block';
  if (
    l.maxPerDay !== null &&
    (!Number.isInteger(l.maxPerDay) || l.maxPerDay < 1 || l.maxPerDay > 8)
  )
    return 'bad_max_per_day';
  if (l.blockSize !== null && l.maxPerDay !== null && l.blockSize > l.maxPerDay)
    return 'block_over_max';
  return null;
}

export interface TeacherTerms {
  /** Hours the teacher is not at this school: hard for the generator. */
  unavailable: { day: number; slot: number }[];
  maxPerDay: number | null;
  /** Wishes (desiderata): count only if the school accepts them. */
  freeDayAmong: number[];
  startFrom: number | null;
  endBy: number | null;
}

export type TeacherTermsProblem =
  | 'unavailable_outside_week'
  | 'duplicate_unavailable'
  | 'bad_max_per_day'
  | 'free_day_outside_week'
  | 'bad_start'
  | 'bad_end'
  | 'start_after_end'
  | 'no_hours_left';

/** The first problem of the terms of a teacher in a school week, or null. */
export function teacherTermsProblem(
  t: TeacherTerms,
  week: TimetableWeekSettings,
): TeacherTermsProblem | null {
  const keys = t.unavailable.map((u) => `${u.day}.${u.slot}`);
  if (
    !t.unavailable.every(
      (u) => Number.isInteger(u.slot) && u.slot >= 1 && u.slot <= weekSlotsOf(week, u.day),
    )
  )
    return 'unavailable_outside_week';
  if (new Set(keys).size !== keys.length) return 'duplicate_unavailable';
  if (
    t.maxPerDay !== null &&
    (!Number.isInteger(t.maxPerDay) || t.maxPerDay < 1 || t.maxPerDay > 8)
  )
    return 'bad_max_per_day';
  if (!t.freeDayAmong.every((d) => week.days.includes(d))) return 'free_day_outside_week';
  const longest = Math.max(...week.days.map((d) => weekSlotsOf(week, d)));
  if (
    t.startFrom !== null &&
    (!Number.isInteger(t.startFrom) || t.startFrom < 1 || t.startFrom > longest)
  )
    return 'bad_start';
  if (t.endBy !== null && (!Number.isInteger(t.endBy) || t.endBy < 1 || t.endBy > longest))
    return 'bad_end';
  if (t.startFrom !== null && t.endBy !== null && t.startFrom > t.endBy) return 'start_after_end';
  const total = week.days.reduce((n, d) => n + weekSlotsOf(week, d), 0);
  if (t.unavailable.length >= total) return 'no_hours_left';
  return null;
}

/** Whether the teacher has written any wish. */
export function hasWishes(t: Pick<TeacherTerms, 'freeDayAmong' | 'startFrom' | 'endBy'>): boolean {
  return t.freeDayAmong.length > 0 || t.startFrom !== null || t.endBy !== null;
}
