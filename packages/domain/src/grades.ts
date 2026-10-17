/**
 * Italian secondary-school grades as teachers write them: "7", "6+", "6½", "7-", "5/6".
 * What "+" and "-" are worth is decided by each school (collegio docenti), so it is
 * configuration, never a constant.
 */
export interface GradeScale {
  min: number;
  max: number;
  plusValue: number;
  minusValue: number;
}

export type GradeParseResult =
  | { ok: true; value: number; written: string }
  | { ok: false; reason: 'empty' | 'unrecognized' | 'out_of_range'; written: string };

export interface WeightedGrade {
  value: number;
  weight: number;
}

export const DEFAULT_GRADE_SCALE: GradeScale = {
  min: 1,
  max: 10,
  plusValue: 0.25,
  minusValue: 0.25,
};

const GRADE_PATTERN = /^(\d{1,2})(?:([.,]\d{1,2})|(½|\+|-)|\/(\d{1,2}))?$/;

export function parseGrade(
  written: string,
  scale: GradeScale = DEFAULT_GRADE_SCALE,
): GradeParseResult {
  const normalized = written.trim().replace(/\s+/g, '');
  if (normalized === '') return { ok: false, reason: 'empty', written };

  const match = GRADE_PATTERN.exec(normalized);
  if (!match) return { ok: false, reason: 'unrecognized', written };

  const [, whole, decimals, modifier, splitUpper] = match;
  const base = Number(whole);
  let value = base;

  if (decimals !== undefined) {
    value = Number(`${whole}.${decimals.slice(1)}`);
  } else if (modifier === '½') {
    value = base + 0.5;
  } else if (modifier === '+') {
    value = base + scale.plusValue;
  } else if (modifier === '-') {
    value = base - scale.minusValue;
  } else if (splitUpper !== undefined) {
    // "5/6" means between 5 and 6: only adjacent grades are a valid split.
    if (Number(splitUpper) !== base + 1) return { ok: false, reason: 'unrecognized', written };
    value = base + 0.5;
  }

  if (value < scale.min || value > scale.max) return { ok: false, reason: 'out_of_range', written };
  return { ok: true, value, written: normalized };
}

/** Weighted mean rounded to two decimals; `null` when nothing counts (no grade or all weights zero). */
export function weightedAverage(grades: readonly WeightedGrade[]): number | null {
  let weightSum = 0;
  let total = 0;
  for (const { value, weight } of grades) {
    if (weight <= 0) continue;
    weightSum += weight;
    total += value * weight;
  }
  if (weightSum === 0) return null;
  return Math.round((total / weightSum) * 100) / 100;
}
