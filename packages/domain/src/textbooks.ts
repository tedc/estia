import {
  TEXTBOOK_LOAN_CRITERIA,
  type TextbookCopyCondition,
  type TextbookLoanCriterion,
} from './vocabulary';

/**
 * Textbooks: ISBN checked by its check digit (ISBN-10 or ISBN-13, kept as ISBN-13), adoptions
 * proposed by the teachers and decided by the teachers' board; copies lent to the students
 * (comodato d'uso), with the requests ranked by the criteria the school deliberated.
 */

/** The ISBN-13 of a code written with or without hyphens; `null` if the check digit is wrong. */
export function normalizeIsbn(value: string): string | null {
  const raw = value.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(raw)) {
    const sum = [...raw.slice(0, 12)].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === Number(raw[12]) ? raw : null;
  }
  if (/^\d{9}[\dX]$/.test(raw)) {
    const sum = [...raw].reduce((s, d, i) => s + (d === 'X' ? 10 : Number(d)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const body = `978${raw.slice(0, 9)}`;
    const s13 = [...body].reduce((s, d, i) => s + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
    return `${body}${(10 - (s13 % 10)) % 10}`;
  }
  return null;
}

export type DecisionCheck =
  | { ok: true }
  | { ok: false; reason: 'already_decided' | 'reference_required' };

/** An adoption is decided once, citing the decision of the teachers' board. */
export function checkAdoptionDecision(input: {
  status: 'proposed' | 'approved' | 'rejected';
  reference: string | null;
}): DecisionCheck {
  if (input.status !== 'proposed') return { ok: false, reason: 'already_decided' };
  if (!input.reference?.trim()) return { ok: false, reason: 'reference_required' };
  return { ok: true };
}

/**
 * The cost of the required books of a class, in cents, against a cap (`null` = no cap set):
 * `overCap` above the cap, `overTolerance` above the cap plus the share the teachers' board may
 * exceed it by with a motivated deliberation (DM 781/2013: 10%). Books without a price are not
 * counted and are reported (`unpriced`), as the total may be short.
 */
export function booksCost(
  books: readonly { priceCents: number | null; required: boolean }[],
  capCents: number | null,
  tolerancePercent = 0,
): { totalCents: number; overCap: boolean; overTolerance: boolean; unpriced: number } {
  const required = books.filter((b) => b.required);
  const totalCents = required.reduce((s, b) => s + (b.priceCents ?? 0), 0);
  const overCap = capCents !== null && totalCents > capCents;
  const limit = capCents === null ? null : Math.floor((capCents * (100 + tolerancePercent)) / 100);
  return {
    totalCents,
    overCap,
    overTolerance: limit !== null && totalCents > limit,
    unpriced: required.filter((b) => b.priceCents === null).length,
  };
}

/** The cap of a year of course from the school's caps (`0` or missing = no cap). */
export function capOfLevel(capsCents: readonly number[], level: number): number | null {
  const cap = capsCents[level - 1];
  return cap ? cap : null;
}

/**
 * How the school lends its books (comodato d'uso), as its bodies deliberated: the ranking
 * criteria of the requests, first to last; the ISEE above which a request is not admitted
 * (`null` = none); by when a book is returned, `MM-DD`, the first such day after the delivery.
 */
export interface TextbookLoanPolicy {
  criteria: readonly TextbookLoanCriterion[];
  iseeMaxCents: number | null;
  returnBy: string;
}

/** Only a suggestion: lower ISEE first, then who asked first; books back by the 30th of June. */
export const DEFAULT_TEXTBOOK_LOAN_POLICY: TextbookLoanPolicy = {
  criteria: ['isee', 'submitted_at'],
  iseeMaxCents: null,
  returnBy: '06-30',
};

export type LoanCriteriaCheck =
  | { ok: true; criteria: TextbookLoanCriterion[] }
  | { ok: false; reason: 'unknown_criterion' | 'repeated_criterion' };

/** The ranking criteria of a school: known ones, each once (none = order of arrival only). */
export function checkLoanCriteria(criteria: readonly string[]): LoanCriteriaCheck {
  const known: readonly string[] = TEXTBOOK_LOAN_CRITERIA;
  if (criteria.some((c) => !known.includes(c))) return { ok: false, reason: 'unknown_criterion' };
  if (new Set(criteria).size !== criteria.length)
    return { ok: false, reason: 'repeated_criterion' };
  return { ok: true, criteria: criteria as TextbookLoanCriterion[] };
}

/** A day of the year, `MM-DD`, that exists every year (the 29th of February does not). */
export function isReturnByDay(value: string): boolean {
  const m = /^(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const month = Number(m[1]);
  const day = Number(m[2]);
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return days !== undefined && day >= 1 && day <= days;
}

/** When a book delivered on a day goes back: the first `returnBy` day on or after it. */
export function loanDueOn(deliveredOn: string, returnBy: string): string {
  const year = Number(deliveredOn.slice(0, 4));
  const same = `${year}-${returnBy}`;
  return same >= deliveredOn ? same : `${year + 1}-${returnBy}`;
}

export interface LoanRequestToRank {
  /** In cents; `null` when the family did not declare it. */
  iseeCents: number | null;
  dependentChildren: number | null;
  /** The year of course of the student, `null` if not enrolled in a class. */
  level: number | null;
  /** ISO timestamp. */
  submittedAt: string;
}

export interface RankedLoanRequest<T> {
  request: T;
  /** 1 = first; equal requests on every criterion share it. `null` when not admitted. */
  position: number | null;
  admitted: boolean;
  /** Why a request is not admitted: over the school's ISEE, or no ISEE while one is required. */
  reason: 'over_isee' | 'isee_missing' | null;
}

type Compare = (a: LoanRequestToRank, b: LoanRequestToRank) => number;

/** Missing values go last. */
const ascending = (a: number | null, b: number | null) =>
  a === null ? (b === null ? 0 : 1) : b === null ? -1 : a - b;

const COMPARE: Record<TextbookLoanCriterion, Compare> = {
  isee: (a, b) => ascending(a.iseeCents, b.iseeCents),
  dependent_children: (a, b) =>
    ascending(
      a.dependentChildren === null ? null : -a.dependentChildren,
      b.dependentChildren === null ? null : -b.dependentChildren,
    ),
  first_year: (a, b) => Number(b.level === 1) - Number(a.level === 1),
  submitted_at: (a, b) =>
    a.submittedAt < b.submittedAt ? -1 : a.submittedAt > b.submittedAt ? 1 : 0,
};

/**
 * The ranking of the requests by the school's criteria, first to last: the admitted ones with
 * their position (ties share it, as no criterion of the school separates them), then those not
 * admitted. Within the same position, the order of arrival.
 */
export function rankLoanRequests<T extends LoanRequestToRank>(
  requests: readonly T[],
  policy: Pick<TextbookLoanPolicy, 'criteria' | 'iseeMaxCents'>,
): RankedLoanRequest<T>[] {
  const reasonOf = (r: T): RankedLoanRequest<T>['reason'] => {
    if (policy.iseeMaxCents === null) return null;
    if (r.iseeCents === null) return 'isee_missing';
    return r.iseeCents > policy.iseeMaxCents ? 'over_isee' : null;
  };
  const byCriteria = (a: T, b: T) => {
    for (const c of policy.criteria) {
      const d = COMPARE[c](a, b);
      if (d !== 0) return d;
    }
    return 0;
  };
  const admitted = requests
    .filter((r) => reasonOf(r) === null)
    .sort((a, b) => byCriteria(a, b) || COMPARE.submitted_at(a, b));
  const ranked: RankedLoanRequest<T>[] = [];
  admitted.forEach((r, i) => {
    const prev = ranked[i - 1];
    const tied = prev && byCriteria(prev.request, r) === 0;
    ranked.push({
      request: r,
      position: tied ? prev.position : i + 1,
      admitted: true,
      reason: null,
    });
  });
  const others = requests
    .filter((r) => reasonOf(r) !== null)
    .sort(COMPARE.submitted_at)
    .map((r) => ({ request: r, position: null, admitted: false, reason: reasonOf(r) }));
  return [...ranked, ...others];
}

export type LoanCheck<R extends string> = { ok: true } | { ok: false; reason: R };

/** A copy is lent when it is in the stock, not on loan, not damaged or lost. */
export function checkLoanDelivery(input: {
  condition: TextbookCopyCondition;
  retired: boolean;
  onLoan: boolean;
  deliveredOn: string;
  dueOn: string;
}): LoanCheck<'copy_not_lendable' | 'copy_on_loan' | 'due_before_delivery'> {
  if (input.retired || input.condition === 'damaged' || input.condition === 'lost')
    return { ok: false, reason: 'copy_not_lendable' };
  if (input.onLoan) return { ok: false, reason: 'copy_on_loan' };
  if (input.dueOn < input.deliveredOn) return { ok: false, reason: 'due_before_delivery' };
  return { ok: true };
}

/** A loan comes back once, not before it went out. */
export function checkLoanReturn(input: {
  deliveredOn: string;
  returnedOn: string | null;
  on: string;
}): LoanCheck<'already_returned' | 'return_before_delivery'> {
  if (input.returnedOn !== null) return { ok: false, reason: 'already_returned' };
  if (input.on < input.deliveredOn) return { ok: false, reason: 'return_before_delivery' };
  return { ok: true };
}

/** A book still out after the day it was due. */
export function isLoanOverdue(
  loan: { dueOn: string; returnedOn: string | null },
  today: string,
): boolean {
  return loan.returnedOn === null && today > loan.dueOn;
}
