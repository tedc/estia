import { SUPPORT_COURSE_KINDS, type SupportCourseKind } from './vocabulary';

/**
 * How a signed substitution counts among a teacher's extra hours (PERS-14): one hour each
 * (`lesson`, the unità oraria of the timetable, whatever its length), or the minutes of the
 * lesson as signed (`minutes`, for a school that pays shorter units by the clock). Add at the end.
 */
export const EXTRA_HOURS_SUBSTITUTION_UNITS = ['lesson', 'minutes'] as const;
export type ExtraHoursSubstitutionUnit = (typeof EXTRA_HOURS_SUBSTITUTION_UNITS)[number];

/** The school's choice on what the register adds up as extra hours of its teachers. */
export interface ExtraHoursRules {
  /** The kinds of support course whose meetings count (corsi di recupero, sportelli, …). */
  supportKinds: readonly SupportCourseKind[];
  substitutionUnit: ExtraHoursSubstitutionUnit;
}

/**
 * Until the school chooses: substitutions one hour each, recovery courses and help desks; an
 * enrichment course is usually paid on its own appointment, so it is left out.
 */
export const DEFAULT_EXTRA_HOURS_RULES: ExtraHoursRules = {
  supportKinds: ['recovery_course', 'help_desk'],
  substitutionUnit: 'lesson',
};

/** Minutes of one hour, the `lesson` unit. */
const HOUR = 60;

/** A fact the register knows about a teacher's day, before the school's rules apply. */
export type ExtraHourItem =
  | {
      source: 'substitution';
      teacherId: string;
      /** YYYY-MM-DD. */
      date: string;
      /** Minutes of the lesson the substitute signed (0 when not signed). */
      minutes: number;
      /** The substitute signed the hour, and neither the signature nor the lesson is annulled. */
      signed: boolean;
      /** The hour paid back minutes the teacher owed (a standing entry of the hour bank). */
      recovered: boolean;
      /** An anticipation: the substitute did their own lesson earlier, not one more hour. */
      anticipation: boolean;
      cancelled: boolean;
    }
  | {
      source: 'support';
      teacherId: string;
      date: string;
      minutes: number;
      kind: SupportCourseKind;
      /** The meeting or its whole course is annulled. */
      cancelled: boolean;
    };

/** The extra hours of one teacher in one month. */
export interface ExtraHoursMonth {
  teacherId: string;
  /** YYYY-MM. */
  month: string;
  substitutions: number;
  substitutionMinutes: number;
  supportMinutes: Record<SupportCourseKind, number>;
  totalMinutes: number;
}

/** Whether an item counts as extra hours under the school's rules, and for how many minutes. */
export function extraMinutesOf(item: ExtraHourItem, rules: ExtraHoursRules): number {
  if (item.cancelled) return 0;
  if (item.source === 'substitution') {
    if (!item.signed || item.recovered || item.anticipation) return 0;
    return rules.substitutionUnit === 'lesson' ? HOUR : Math.max(0, item.minutes);
  }
  return rules.supportKinds.includes(item.kind) ? Math.max(0, item.minutes) : 0;
}

/**
 * Adds up, for each teacher and month, the extra hours the register already knows: signed
 * substitutions not done to recover owed minutes, and the meetings of the support courses the
 * school counts. Annulled acts never count. Ordered by teacher, then month.
 */
export function extraHoursByMonth(
  items: readonly ExtraHourItem[],
  rules: ExtraHoursRules,
): ExtraHoursMonth[] {
  const byKey = new Map<string, ExtraHoursMonth>();
  for (const item of items) {
    const minutes = extraMinutesOf(item, rules);
    if (minutes === 0) continue;
    const month = item.date.slice(0, 7);
    const key = `${item.teacherId}|${month}`;
    let row = byKey.get(key);
    if (!row) {
      row = {
        teacherId: item.teacherId,
        month,
        substitutions: 0,
        substitutionMinutes: 0,
        supportMinutes: Object.fromEntries(SUPPORT_COURSE_KINDS.map((k) => [k, 0])) as Record<
          SupportCourseKind,
          number
        >,
        totalMinutes: 0,
      };
      byKey.set(key, row);
    }
    if (item.source === 'substitution') {
      row.substitutions += 1;
      row.substitutionMinutes += minutes;
    } else {
      row.supportMinutes[item.kind] += minutes;
    }
    row.totalMinutes += minutes;
  }
  return [...byKey.values()].sort(
    (a, b) => a.teacherId.localeCompare(b.teacherId) || a.month.localeCompare(b.month),
  );
}

/** The months from `from` to `to` (YYYY-MM, both included); empty when out of order. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [y, m] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  while (y < ty || (y === ty && m <= tm)) {
    months.push(`${y}-${String(m).padStart(2, '0')}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return months;
}

/** The last day of a month (YYYY-MM), as YYYY-MM-DD. */
export function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const day = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, '0')}`;
}
