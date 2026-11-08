/**
 * Scrutini (end-of-period assessment): grade proposals prefilled from the period's grades, the
 * final average and the school credit (credito scolastico) of the last three years.
 */

import type { ReligionChoice } from './vocabulary';

/**
 * Proposal from a weighted average: the whole part, plus one when the decimals reach the
 * school's threshold (0.5 = usual rounding; 1 = always down). `null` without grades.
 */
export function proposeGrade(average: number | null, threshold: number): number | null {
  if (!(threshold > 0 && threshold <= 1))
    throw new RangeError(`threshold must be in (0, 1], got ${threshold}`);
  if (average === null) return null;
  const whole = Math.floor(average);
  // Averages carry two decimals: compare in hundredths to avoid floating-point noise.
  const decimals = Math.round((average - whole) * 100);
  const proposal = decimals >= Math.round(threshold * 100) ? whole + 1 : whole;
  return Math.min(10, Math.max(1, proposal));
}

/**
 * Mean M of the final grades, behaviour included (D.Lgs. 62/2017, Allegato A: «il voto di
 * comportamento concorre alla determinazione della media M»). `null` without grades.
 */
export function scrutinyAverage(grades: readonly number[]): number | null {
  if (grades.length === 0) return null;
  return grades.reduce((sum, g) => sum + g, 0) / grades.length;
}

export interface CreditBand {
  min: number;
  max: number;
}

/**
 * D.Lgs. 62/2017, Allegato A: credit band by mean M and year of course (III, IV, V).
 * Rows: M < 6, M = 6, 6 < M ≤ 7, 7 < M ≤ 8, 8 < M ≤ 9, 9 < M ≤ 10. `null` = no band («-»).
 */
const CREDIT_TABLE: Record<3 | 4 | 5, readonly (CreditBand | null)[]> = {
  3: [
    null,
    { min: 7, max: 8 },
    { min: 8, max: 9 },
    { min: 9, max: 10 },
    { min: 10, max: 11 },
    { min: 11, max: 12 },
  ],
  4: [
    null,
    { min: 8, max: 9 },
    { min: 9, max: 10 },
    { min: 10, max: 11 },
    { min: 11, max: 12 },
    { min: 12, max: 13 },
  ],
  5: [
    { min: 7, max: 8 },
    { min: 9, max: 10 },
    { min: 10, max: 11 },
    { min: 11, max: 12 },
    { min: 13, max: 14 },
    { min: 14, max: 15 },
  ],
};

function creditRow(average: number): number {
  if (average < 6) return 0;
  if (average === 6) return 1;
  if (average <= 7) return 2;
  if (average <= 8) return 3;
  if (average <= 9) return 4;
  return 5;
}

/** The band for a year of course; `null` for years 1–2 (no credit) or when the table has «-». */
export function creditBand(level: number, average: number): CreditBand | null {
  if (!Number.isFinite(average) || average < 0 || average > 10)
    throw new RangeError(`average must be between 0 and 10, got ${average}`);
  if (level !== 3 && level !== 4 && level !== 5) return null;
  return CREDIT_TABLE[level][creditRow(average)] ?? null;
}

export interface CreditRequest {
  level: number;
  average: number;
  behaviourGrade: number;
  /** The class council assigns the upper end of the band. */
  upper: boolean;
}

export type CreditDecision =
  | { ok: true; credit: number | null; band: CreditBand | null }
  | { ok: false; reason: 'upper_requires_behaviour_9' };

/**
 * Points within the band: the lower end, or the upper one when the council decides it. The upper
 * end needs a behaviour grade of at least 9 (D.Lgs. 62/2017, art. 15, c. 2-bis, introduced by
 * L. 150/2024). No band, no credit (`credit: null`).
 */
export function creditFor(request: CreditRequest): CreditDecision {
  const band = creditBand(request.level, request.average);
  if (!band) return { ok: true, credit: null, band: null };
  if (request.upper && request.behaviourGrade < 9)
    return { ok: false, reason: 'upper_requires_behaviour_9' };
  return { ok: true, credit: request.upper ? band.max : band.min, band };
}

/** A proposal of an open scrutinio as it stands, before it is recalculated. */
export interface StoredProposal {
  /** The average recorded when the scrutinio opened or was last recalculated (two decimals). */
  average: number | null;
  proposedGrade: number | null;
  /** A teacher confirmed or changed it by hand (`scrutiny_grades.updated_by` is set). */
  changedByHand: boolean;
}

/** The school's choices for recalculating the proposals (`schools`, SCRUTINY settings). */
export interface RecomputeRules {
  /** Decimals from which the average rounds up, as in `proposeGrade`. */
  threshold: number;
  /** A proposal a teacher changed by hand stays as it is (only its average is updated). */
  keepChangedByHand: boolean;
}

/** What a recalculation writes on a proposal; `null` when nothing changes. */
export interface RecomputedProposal {
  average: number | null;
  proposedGrade: number | null;
  /** The proposal was a teacher's and is replaced by the computed one: it is no longer by hand. */
  resetsHand: boolean;
}

/**
 * Recalculates a proposal from the period's grades as they are now (SCR-1). The average always
 * follows the grades; the proposal follows it unless a teacher changed it by hand and the school
 * keeps the teachers' proposals. `null` when the row stays exactly as it is.
 */
export function recomputeProposal(
  stored: StoredProposal,
  average: number | null,
  rules: RecomputeRules,
): RecomputedProposal | null {
  const rounded = average === null ? null : Math.round(average * 100) / 100;
  const keeps = stored.changedByHand && rules.keepChangedByHand;
  const proposedGrade = keeps ? stored.proposedGrade : proposeGrade(rounded, rules.threshold);
  const resetsHand = stored.changedByHand && !keeps;
  if (rounded === stored.average && proposedGrade === stored.proposedGrade && !resetsHand)
    return null;
  return { average: rounded, proposedGrade, resetsHand };
}

/**
 * Catholic religion (IRC) and the alternative activity get a judgement, not a grade (DPR
 * 122/2009, art. 2, c. 4-5 and art. 4, c. 1); individual study and leaving school get nothing.
 */
export const RELIGION_JUDGEMENT_KINDS = ['catholic_religion', 'alternative_activity'] as const;
export type ReligionJudgementKind = (typeof RELIGION_JUDGEMENT_KINDS)[number];

/**
 * The register's suggested scale of judgements, from the lowest: the school chooses its own
 * (a criterion of the collegio docenti, `schools.religion_judgement_scale`).
 */
export const DEFAULT_RELIGION_JUDGEMENT_SCALE: readonly string[] = [
  'insufficiente',
  'sufficiente',
  'discreto',
  'buono',
  'distinto',
  'ottimo',
];

/** Which judgement a student gets for the choice about IRC of the year, or `null` for none. */
export function religionJudgementKind(
  choice: ReligionChoice | null | undefined,
): ReligionJudgementKind | null {
  return choice === 'catholic_religion' || choice === 'alternative_activity' ? choice : null;
}

/**
 * The judgement as the school's scale spells it, matched regardless of case and of spaces at the
 * ends; `null` when it is not a voice of the scale.
 */
export function judgementInScale(scale: readonly string[], judgement: string): string | null {
  const wanted = judgement.trim().toLocaleLowerCase('it');
  if (!wanted) return null;
  return scale.find((voice) => voice.trim().toLocaleLowerCase('it') === wanted) ?? null;
}

export type JudgementScaleCheck =
  | { ok: true; scale: string[] }
  | { ok: false; reason: 'too_few' }
  | { ok: false; reason: 'duplicate'; voice: string };

/** A scale has at least two voices, none repeated (case aside); voices are trimmed. */
export function checkJudgementScale(scale: readonly string[]): JudgementScaleCheck {
  const voices = scale.map((v) => v.trim()).filter((v) => v.length > 0);
  if (voices.length < 2) return { ok: false, reason: 'too_few' };
  const seen = new Set<string>();
  for (const voice of voices) {
    const key = voice.toLocaleLowerCase('it');
    if (seen.has(key)) return { ok: false, reason: 'duplicate', voice };
    seen.add(key);
  }
  return { ok: true, scale: voices };
}
