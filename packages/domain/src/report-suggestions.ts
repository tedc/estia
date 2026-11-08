/**
 * The report the register proposes for an appointment (COMP-4): from what it already knows the
 * person did (meetings of the courses, PCTO activities as tutor, hours of cover beyond the
 * timetable), of the kinds the line of the bargaining pays. Which kinds a line pays and how the
 * minutes become whole hours are the school's choices, given here as parameters.
 */
import { isoWeekday } from './timetable';
import { REPORT_SOURCES, type ReportHourRounding, type ReportSource } from './vocabulary';

/** The default rounding of the minutes of a proposed report: never an hour not done. */
export const DEFAULT_REPORT_HOUR_ROUNDING: ReportHourRounding = 'down';

/** Minutes as whole hours, by the school's rounding. */
export function roundToHours(minutes: number, rounding: ReportHourRounding): number {
  const hours = Math.max(0, minutes) / 60;
  if (rounding === 'up') return Math.ceil(hours);
  if (rounding === 'nearest') return Math.round(hours);
  return Math.floor(hours);
}

/** The sources a line pays, as the school chose them: known ones only, each once, in order. */
export function knownReportSources(sources: readonly string[]): ReportSource[] {
  return REPORT_SOURCES.filter((s) => sources.includes(s));
}

/** Something the register knows the person did: a meeting, a PCTO activity, an hour of cover. */
export interface RegisterActivity {
  source: ReportSource;
  /** What groups the dates: the course, the PCTO activity, the hours of cover. */
  label: string;
  date: string;
  minutes: number;
}

export interface SuggestedReportGroup {
  source: ReportSource;
  label: string;
  /** In order; a date twice for two things the same day. */
  dates: string[];
  minutes: number;
}

export interface SuggestedReport {
  /** The whole hours to propose, by the school's rounding. */
  hours: number;
  minutes: number;
  /** By source in the register's order, then by label. */
  groups: SuggestedReportGroup[];
  /** The proposal goes beyond the hours appointed: only those are paid. */
  overAppointed: boolean;
}

/**
 * What the person did in the period, of the kinds the line pays, in whole hours by the school's
 * rounding. A proposal only: the person corrects it before sending.
 */
export function suggestReport(input: {
  sources: readonly ReportSource[];
  period: { startsOn: string; endsOn: string };
  activities: readonly RegisterActivity[];
  rounding: ReportHourRounding;
  /** Hours appointed; `null` for a lump sum. */
  appointedHours: number | null;
}): SuggestedReport {
  const byKey = new Map<string, SuggestedReportGroup>();
  for (const a of input.activities) {
    if (
      !input.sources.includes(a.source) ||
      a.minutes <= 0 ||
      a.date < input.period.startsOn ||
      a.date > input.period.endsOn
    )
      continue;
    const key = `${a.source}|${a.label}`;
    const g = byKey.get(key) ?? { source: a.source, label: a.label, dates: [], minutes: 0 };
    g.dates.push(a.date);
    g.minutes += a.minutes;
    byKey.set(key, g);
  }
  const order = (s: ReportSource) => REPORT_SOURCES.indexOf(s);
  const groups = [...byKey.values()]
    .map((g) => ({ ...g, dates: [...g.dates].sort() }))
    .sort((a, b) => order(a.source) - order(b.source) || a.label.localeCompare(b.label, 'it'));
  const minutes = groups.reduce((s, g) => s + g.minutes, 0);
  const hours = roundToHours(minutes, input.rounding);
  return {
    hours,
    minutes,
    groups,
    overAppointed: input.appointedHours !== null && hours > input.appointedHours,
  };
}

/**
 * Whether an hour of cover was beyond the timetable (ora eccedente): not one of the teacher's
 * hours at disposal on that weekday, nor given back to the hour bank. An hour freed by the
 * teacher's own class away is not known afterwards: the teacher corrects the proposal.
 */
export function isExtraCoverHour(
  cover: { date: string; slot: number; recovered: boolean },
  disposal: readonly { weekday: number; slot: number; validFrom: string; validTo: string | null }[],
): boolean {
  if (cover.recovered) return false;
  const weekday = isoWeekday(cover.date);
  return !disposal.some(
    (d) =>
      d.weekday === weekday &&
      d.slot === cover.slot &&
      d.validFrom <= cover.date &&
      (d.validTo === null || d.validTo >= cover.date),
  );
}
