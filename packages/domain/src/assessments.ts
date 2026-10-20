/**
 * How many assessments (verifiche) a class may have: a limit per day and, optionally, per week,
 * decided by each school (collegio docenti / regolamento d'istituto). The rule is checked before
 * saving, so the conflict is caught when planning, not discovered in class.
 */
export interface AssessmentLimits {
  maxPerDay: number;
  /** `null`: no weekly limit. */
  maxPerWeek: number | null;
}

export const DEFAULT_ASSESSMENT_LIMITS: AssessmentLimits = { maxPerDay: 2, maxPerWeek: null };

export type AssessmentConflict =
  | { rule: 'per_day'; limit: number; count: number; date: string }
  | { rule: 'per_week'; limit: number; count: number; from: string; to: string };

export interface AssessmentLoadCheck {
  ok: boolean;
  conflicts: AssessmentConflict[];
}

/** Monday to Sunday of the week of `date` (YYYY-MM-DD). */
export function weekOf(date: string): { from: string; to: string } {
  const day = parseDate(date);
  const weekday = (day.getUTCDay() + 6) % 7; // Monday = 0
  const monday = new Date(day.getTime() - weekday * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return { from: formatDate(monday), to: formatDate(sunday) };
}

/**
 * Would one more assessment on `date` break the limits? `planned` are the class's other standing
 * assessments (cancelled ones excluded). Counts include the new one.
 */
export function checkAssessmentLoad(
  date: string,
  planned: readonly { date: string }[],
  limits: AssessmentLimits = DEFAULT_ASSESSMENT_LIMITS,
): AssessmentLoadCheck {
  const conflicts: AssessmentConflict[] = [];
  const sameDay = planned.filter((p) => p.date === date).length + 1;
  if (sameDay > limits.maxPerDay) {
    conflicts.push({ rule: 'per_day', limit: limits.maxPerDay, count: sameDay, date });
  }
  if (limits.maxPerWeek !== null) {
    const week = weekOf(date);
    const sameWeek = planned.filter((p) => p.date >= week.from && p.date <= week.to).length + 1;
    if (sameWeek > limits.maxPerWeek) {
      conflicts.push({ rule: 'per_week', limit: limits.maxPerWeek, count: sameWeek, ...week });
    }
  }
  return { ok: conflicts.length === 0, conflicts };
}

function parseDate(date: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const parsed = match
    ? new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
    : null;
  if (!parsed || Number.isNaN(parsed.getTime()) || formatDate(parsed) !== date) {
    throw new RangeError(`expected a YYYY-MM-DD date, got ${date}`);
  }
  return parsed;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
