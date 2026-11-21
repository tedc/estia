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

const UNITS = [
  'zero',
  'uno',
  'due',
  'tre',
  'quattro',
  'cinque',
  'sei',
  'sette',
  'otto',
  'nove',
  'dieci',
  'undici',
  'dodici',
  'tredici',
  'quattordici',
  'quindici',
  'sedici',
  'diciassette',
  'diciotto',
  'diciannove',
];
const TENS = [
  '',
  '',
  'venti',
  'trenta',
  'quaranta',
  'cinquanta',
  'sessanta',
  'settanta',
  'ottanta',
  'novanta',
];

/** An Italian number from 0 to 99 in words: 25 is «venticinque», 81 «ottantuno», 23 «ventitré». */
function numberInWords(n: number): string {
  if (n < 20) return UNITS[n] ?? String(n);
  const tens = TENS[Math.floor(n / 10)] ?? '';
  const unit = n % 10;
  if (unit === 0) return tens;
  // «venti» + «uno» = «ventuno», «trenta» + «otto» = «trentotto».
  const stem = unit === 1 || unit === 8 ? tens.slice(0, -1) : tens;
  return `${stem}${unit === 3 ? 'tré' : UNITS[unit]}`;
}

/**
 * A grade as it is said aloud, for screen readers (A11Y-11): «7-» is «sette meno», «6+» «sei
 * più», «6½» and «6,5» «sei e mezzo», «5/6» «tra cinque e sei», «7,25» «sette virgola
 * venticinque». A text that is not a grade comes back as it is: a reader says what was written.
 */
export function spokenGrade(written: string): string {
  const normalized = written.trim().replace(/\s+/g, '');
  const match = GRADE_PATTERN.exec(normalized);
  if (!match) return written.trim();
  const [, whole, decimals, modifier, splitUpper] = match;
  const base = numberInWords(Number(whole));
  if (decimals !== undefined) {
    const digits = decimals.slice(1);
    if (digits === '5' || digits === '50') return `${base} e mezzo`;
    const words = numberInWords(Number(digits));
    return `${base} virgola ${digits.length === 2 && digits.startsWith('0') ? `zero ${words}` : words}`;
  }
  if (modifier === '½') return `${base} e mezzo`;
  if (modifier === '+') return `${base} più`;
  if (modifier === '-') return `${base} meno`;
  if (splitUpper !== undefined) return `tra ${base} e ${numberInWords(Number(splitUpper))}`;
  return base;
}
