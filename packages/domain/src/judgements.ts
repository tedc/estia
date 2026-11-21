import { type WeightedGrade, weightedAverage } from './grades';
import type { EvaluationForm, FamilyJudgementVisibility } from './vocabulary';

/**
 * Judgements of everyday tests (ORD-8): «Distinto» instead of «8», on a scale of the school for
 * the level (`dailyJudgementScale` of packages/domain/src/school-level-rules.ts), best first.
 * There is no mean of judgements: the register shows how they go, not a number.
 */
export type JudgementParseResult =
  | { ok: true; judgement: string; rank: number; scaleSize: number }
  | { ok: false; reason: 'empty' | 'not_in_scale'; written: string };

/**
 * The one key that gives each judgement in the register, in the scale's order: «1» the best,
 * then «2», … and «0» for the tenth (a scale has at most ten judgements).
 */
export function judgementKeys(scale: readonly string[]): string[] {
  return scale.map((_, i) => (i === 9 ? '0' : String(i + 1)));
}

/**
 * Reads what the teacher chose: the judgement itself, in any case, or its key. `rank` is its
 * place in the scale, 1 the best; `scaleSize` keeps how long the scale was that day.
 */
export function parseJudgement(written: string, scale: readonly string[]): JudgementParseResult {
  const text = written.trim().replace(/\s+/g, ' ');
  if (text === '') return { ok: false, reason: 'empty', written };
  const keys = judgementKeys(scale);
  const wanted = text.toLocaleLowerCase('it');
  const index = scale.findIndex(
    (judgement, i) => judgement.toLocaleLowerCase('it') === wanted || keys[i] === text,
  );
  const judgement = scale[index];
  if (judgement === undefined) return { ok: false, reason: 'not_in_scale', written };
  return { ok: true, judgement, rank: index + 1, scaleSize: scale.length };
}

/**
 * The mean of a student's marks where the level evaluates everyday tests in tenths; `null`
 * with judgements (or no evaluation): a mean of «Buono» and «Ottimo» means nothing.
 */
export function averageOfMarks(
  form: EvaluationForm,
  grades: readonly WeightedGrade[],
): number | null {
  if (form !== 'tenths') return null;
  return weightedAverage(grades);
}

export interface RankedJudgement {
  date: string;
  rank: number;
}

export type JudgementDirection = 'better' | 'worse' | 'steady';

export interface JudgementTrend {
  /** How many judgements count (cancelled ones never do). */
  count: number;
  /** The rank of the last judgement, 1 the best; `null` without judgements. */
  latestRank: number | null;
  /** The last against the one before: `null` with fewer than two. */
  direction: JudgementDirection | null;
  /** How many of each judgement, in the scale's order. */
  counts: number[];
}

/**
 * How a student's judgements go, in date order (the order given breaks ties): the last one,
 * whether it is better or worse than the one before, and how many of each. Never a mean.
 */
export function judgementTrend(
  judgements: readonly RankedJudgement[],
  scaleSize: number,
): JudgementTrend {
  const sorted = judgements
    .map((j, i) => ({ ...j, i }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.i - b.i);
  const counts = Array.from({ length: scaleSize }, () => 0);
  for (const j of sorted)
    if (j.rank >= 1 && j.rank <= scaleSize) counts[j.rank - 1] = (counts[j.rank - 1] ?? 0) + 1;
  const last = sorted.at(-1);
  const before = sorted.at(-2);
  let direction: JudgementDirection | null = null;
  if (last && before)
    direction = last.rank < before.rank ? 'better' : last.rank > before.rank ? 'worse' : 'steady';
  return { count: sorted.length, latestRank: last?.rank ?? null, direction, counts };
}

/**
 * Whether the family (and the student) sees a judgement between one period and the next: the
 * school chooses every judgement, only those the teacher made visible, or none. A cancelled
 * judgement is never shown to them.
 */
export function familySeesJudgement(
  visibility: FamilyJudgementVisibility,
  judgement: { visibleToFamily: boolean; cancelled: boolean },
): boolean {
  if (judgement.cancelled) return false;
  if (visibility === 'all') return true;
  if (visibility === 'chosen') return judgement.visibleToFamily;
  return false;
}
