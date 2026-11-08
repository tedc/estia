import { ASSESSMENT_KINDS, type AssessmentKind } from './vocabulary';

/**
 * How many assessments (verifiche) a class may have: a limit per day and, optionally, per week,
 * decided by each school (collegio docenti / regolamento d'istituto). The rule is checked before
 * saving, so the conflict is caught when planning, not discovered in class.
 */
export interface AssessmentLimits {
  maxPerDay: number;
  /** `null`: no weekly limit. */
  maxPerWeek: number | null;
  /**
   * The kinds that count in the limits, chosen by the school (e.g. only written and practical
   * tests, not orals). Absent: every kind counts, as before REG-6.
   */
  countedKinds?: readonly AssessmentKind[];
}

/** Every kind counts until the school decides otherwise. */
export const DEFAULT_COUNTED_ASSESSMENT_KINDS: readonly AssessmentKind[] = ASSESSMENT_KINDS;

export const DEFAULT_ASSESSMENT_LIMITS: AssessmentLimits = { maxPerDay: 2, maxPerWeek: null };

/**
 * An assessment as the limits see it. `students`: the members of the study group it is for
 * (languages, articulations, alternative activity); absent or `null`, the whole class.
 */
export interface LoadedAssessment {
  kind?: AssessmentKind;
  students?: readonly string[] | null;
}

export interface PlannedAssessment extends LoadedAssessment {
  date: string;
}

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
 *
 * Only the kinds the school counts (`limits.countedKinds`) are counted: a new assessment of a
 * kind that does not count is always allowed. The count is per student: an assessment of a study
 * group weighs only on its members, so two language groups with a test each the same day give
 * every student one test, not two. The count reported is the busiest student's.
 */
export function checkAssessmentLoad(
  date: string,
  planned: readonly PlannedAssessment[],
  limits: AssessmentLimits = DEFAULT_ASSESSMENT_LIMITS,
  candidate: LoadedAssessment = {},
): AssessmentLoadCheck {
  const counted = new Set<AssessmentKind>(limits.countedKinds ?? DEFAULT_COUNTED_ASSESSMENT_KINDS);
  const counts = (p: LoadedAssessment) => p.kind === undefined || counted.has(p.kind);
  if (!counts(candidate)) return { ok: true, conflicts: [] };
  const relevant = planned.filter(counts);
  const conflicts: AssessmentConflict[] = [];
  const sameDay = loadOf(
    relevant.filter((p) => p.date === date),
    candidate,
  );
  if (sameDay > limits.maxPerDay) {
    conflicts.push({ rule: 'per_day', limit: limits.maxPerDay, count: sameDay, date });
  }
  if (limits.maxPerWeek !== null) {
    const week = weekOf(date);
    const sameWeek = loadOf(
      relevant.filter((p) => p.date >= week.from && p.date <= week.to),
      candidate,
    );
    if (sameWeek > limits.maxPerWeek) {
      conflicts.push({ rule: 'per_week', limit: limits.maxPerWeek, count: sameWeek, ...week });
    }
  }
  return { ok: conflicts.length === 0, conflicts };
}

/**
 * The most assessments one student of the candidate's audience would have among `planned`, with
 * the candidate: whole-class ones weigh on everyone, group ones on their members only.
 */
function loadOf(planned: readonly LoadedAssessment[], candidate: LoadedAssessment): number {
  const wholeClass = planned.filter((p) => !p.students).length;
  const perStudent = new Map<string, number>();
  for (const p of planned) {
    for (const student of new Set(p.students ?? [])) {
      perStudent.set(student, (perStudent.get(student) ?? 0) + 1);
    }
  }
  // A whole-class candidate reaches every student; a group one only its members.
  const audience = candidate.students ?? [...perStudent.keys()];
  const busiest = Math.max(0, ...audience.map((s) => perStudent.get(s) ?? 0));
  return wholeClass + busiest + 1;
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
