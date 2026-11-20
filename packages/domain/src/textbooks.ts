/**
 * Textbooks: ISBN checked by its check digit (ISBN-10 or ISBN-13, kept as ISBN-13), adoptions
 * proposed by the teachers and decided by the teachers' board, published by class and exported;
 * copies lent to the students (comodato d'uso), with the requests ranked by the criteria the
 * school deliberated.
 */

import { toCsv } from './csv';
import {
  TEXTBOOK_LOAN_CRITERIA,
  type TextbookCopyCondition,
  type TextbookFormat,
  type TextbookLoanCriterion,
  type TextbookLoanMissingIsee,
} from './vocabulary';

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

/**
 * The cap of a year of course from the school's caps (`0` or missing = no cap). A section of the
 * infanzia (level null) has no cap.
 */
export function capOfLevel(capsCents: readonly number[], level: number | null): number | null {
  if (level === null) return null;
  const cap = capsCents[level - 1];
  return cap ? cap : null;
}

/** How much lower the cap of a class is when its books are mixed or digital, in percent. */
export interface FormatReductions {
  /** Every required book mixed (tipo b) or digital: DM 781/2013 says 10%. */
  mixedPercent: number;
  /** Every required book digital only (tipo c): DM 781/2013 says 30%. */
  digitalPercent: number;
}

/** The reductions of DM 781/2013, the starting value of every school. */
export const DEFAULT_FORMAT_REDUCTIONS: FormatReductions = { mixedPercent: 10, digitalPercent: 30 };

/**
 * The cap of a class given the format of its required books: lowered by the digital reduction
 * when every required book is digital only, by the mixed one when every one is mixed or digital
 * (one printed book among them keeps the full cap). No required book keeps the cap as it is.
 */
export function capForFormats(
  capCents: number | null,
  books: readonly { format: TextbookFormat; required: boolean }[],
  reductions: FormatReductions,
): { capCents: number | null; reductionPercent: number } {
  const required = books.filter((b) => b.required);
  let reductionPercent = 0;
  if (required.length > 0 && required.every((b) => b.format === 'digital'))
    reductionPercent = reductions.digitalPercent;
  else if (required.length > 0 && required.every((b) => b.format !== 'print_with_digital'))
    reductionPercent = reductions.mixedPercent;
  if (capCents === null) return { capCents: null, reductionPercent };
  return { capCents: Math.floor((capCents * (100 - reductionPercent)) / 100), reductionPercent };
}

/**
 * Where the books of a class stand against its cap: no cap set, within it, over it and covered
 * by the motivated deliberation of the teachers' board (only within the tolerance), over it and
 * waiting for that deliberation, or over the tolerance (the list must change whatever the board
 * says).
 */
export const CAP_VERDICTS = [
  'no_cap',
  'within',
  'covered',
  'needs_motivation',
  'over_tolerance',
] as const;
export type CapVerdict = (typeof CAP_VERDICTS)[number];

export function capVerdict(input: {
  totalCents: number;
  capCents: number | null;
  tolerancePercent: number;
  motivated: boolean;
}): { verdict: CapVerdict; excessCents: number } {
  if (input.capCents === null) return { verdict: 'no_cap', excessCents: 0 };
  const excessCents = Math.max(0, input.totalCents - input.capCents);
  if (excessCents === 0) return { verdict: 'within', excessCents };
  const limit = Math.floor((input.capCents * (100 + input.tolerancePercent)) / 100);
  if (input.totalCents > limit) return { verdict: 'over_tolerance', excessCents };
  return { verdict: input.motivated ? 'covered' : 'needs_motivation', excessCents };
}

const VERDICT_LABELS: Record<CapVerdict, string> = {
  no_cap: 'Tetto non impostato',
  within: 'Entro il tetto',
  covered: 'Coperto dalla delibera motivata',
  needs_motivation: 'Serve la delibera motivata',
  over_tolerance: 'Oltre lo sforamento ammesso',
};

const euros = (cents: number | null) => (cents === null ? null : (cents / 100).toFixed(2));

/**
 * The prospect of the books' cost by year of course and course of study, one row per class: to
 * attach to the deliberation of the teachers' board. Amounts in euro with a dot.
 */
export function textbookCostsCsv(
  rows: readonly {
    level: number;
    courseName: string | null;
    section: string;
    totalCents: number;
    baseCapCents: number | null;
    reductionPercent: number;
    capCents: number | null;
    excessCents: number;
    verdict: CapVerdict;
    motivationReference: string | null;
    unpricedBooks: number;
  }[],
): string {
  const header = [
    'Anno di corso',
    'Indirizzo',
    'Classe',
    'Spesa (€)',
    'Tetto (€)',
    'Riduzione per formato (%)',
    'Tetto applicato (€)',
    'Sforamento (€)',
    'Esito',
    'Delibera motivata',
    'Libri senza prezzo',
  ];
  const body = [...rows]
    .sort(
      (a, b) =>
        a.level - b.level ||
        (a.courseName ?? '').localeCompare(b.courseName ?? '') ||
        a.section.localeCompare(b.section),
    )
    .map((r) => [
      r.level,
      r.courseName,
      `${r.level}${r.section}`,
      euros(r.totalCents),
      euros(r.baseCapCents),
      r.reductionPercent,
      euros(r.capCents),
      euros(r.excessCents),
      VERDICT_LABELS[r.verdict],
      r.motivationReference,
      r.unpricedBooks,
    ]);
  return toCsv([header, ...body]);
}

/** What the school chooses about the book list shown to students and families (TXT-2). */
export interface BookListOptions {
  /** Whether students and families see the recommended books too, not only the required ones. */
  familiesSeeRecommended: boolean;
  /** Whether a student, or the family, may keep the activation code of a book in the register. */
  activationCodes: boolean;
}

/** The behaviour before the school chooses: every book of the list, activation codes allowed. */
export const DEFAULT_BOOK_LIST_OPTIONS: BookListOptions = {
  familiesSeeRecommended: true,
  activationCodes: true,
};

/**
 * The books of a class for a student or a family: the recommended ones only if the school shows
 * them, the activation code kept by the student next to each book, the total of the required
 * books and of the recommended ones. Books without a price are counted in `unpriced`, as the
 * totals may be short.
 */
export function studentBookList<
  B extends { id: string; priceCents: number | null; required: boolean },
>(
  books: readonly B[],
  codes: ReadonlyMap<string, string>,
  options: BookListOptions,
): {
  books: (B & { activationCode: string | null })[];
  totalCents: number;
  recommendedTotalCents: number;
  unpriced: number;
} {
  const shown = books.filter((b) => b.required || options.familiesSeeRecommended);
  const sum = (list: readonly B[]) => list.reduce((s, b) => s + (b.priceCents ?? 0), 0);
  return {
    books: shown.map((b) => ({
      ...b,
      activationCode: options.activationCodes ? (codes.get(b.id) ?? null) : null,
    })),
    totalCents: sum(shown.filter((b) => b.required)),
    recommendedTotalCents: sum(shown.filter((b) => !b.required)),
    unpriced: shown.filter((b) => b.priceCents === null).length,
  };
}

/**
 * The link to the digital version of a book or the platform of its publisher: an `https://`
 * address with a domain and without credentials, kept as written; `null` if it is not one.
 */
export function normalizeDigitalLink(value: string): string | null {
  const raw = value.trim();
  if (raw.length === 0 || raw.length > 500) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.'))
    return null;
  return raw;
}

/**
 * The activation code of a book as the student wrote it: trimmed, 1–100 characters; `null` if
 * empty, too long or with control characters.
 */
export function normalizeActivationCode(value: string): string | null {
  const raw = value.trim();
  if (raw.length === 0 || raw.length > 100) return null;
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return null;
  }
  return raw;
}

/**
 * How the school lends its books (comodato d'uso), as its bodies deliberated: the ranking
 * criteria of the requests, first to last; the ISEE above which a request is not admitted
 * (`null` = none); with one, whether a request without ISEE is left out or ranked last; by when
 * a book is returned, `MM-DD`, the first such day after the delivery.
 */
export interface TextbookLoanPolicy {
  criteria: readonly TextbookLoanCriterion[];
  iseeMaxCents: number | null;
  missingIsee: TextbookLoanMissingIsee;
  returnBy: string;
}

/** Only a suggestion: lower ISEE first, then who asked first; books back by the 30th of June. */
export const DEFAULT_TEXTBOOK_LOAN_POLICY: TextbookLoanPolicy = {
  criteria: ['isee', 'submitted_at'],
  iseeMaxCents: null,
  missingIsee: 'exclude',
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
  policy: Pick<TextbookLoanPolicy, 'criteria' | 'iseeMaxCents' | 'missingIsee'>,
): RankedLoanRequest<T>[] {
  const reasonOf = (r: T): RankedLoanRequest<T>['reason'] => {
    if (policy.iseeMaxCents === null) return null;
    // Ranked last: the `isee` criterion already puts a request without one after the others.
    if (r.iseeCents === null) return policy.missingIsee === 'exclude' ? 'isee_missing' : null;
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

/** The separator of the file of the adoptions: what the school's recipient reads. */
export const TEXTBOOK_EXPORT_SEPARATORS = ['semicolon', 'comma', 'tab'] as const;
export type TextbookExportSeparator = (typeof TEXTBOOK_EXPORT_SEPARATORS)[number];

/**
 * The school's choices on publishing its adopted books (TXT-4): whether the lists by class are on
 * its public page, with the prices and with the recommended books, and the separator of the file
 * of the adoptions for booksellers, publishers and the communication of the adoptions.
 */
export interface TextbookPublicationRules {
  published: boolean;
  showPrices: boolean;
  showRecommended: boolean;
  exportSeparator: TextbookExportSeparator;
}

/** The register's suggestion: lists public, with prices and recommended books, `;` for Excel. */
export const DEFAULT_TEXTBOOK_PUBLICATION: TextbookPublicationRules = {
  published: true,
  showPrices: true,
  showRecommended: true,
  exportSeparator: 'semicolon',
};

/** An adoption as the public lists and the file read it. */
export interface PublishableAdoption {
  level: number;
  section: string;
  courseId: string | null;
  courseName: string | null;
  courseCode: string | null;
  subjectName: string;
  kind: 'new_adoption' | 'confirmation';
  isbn: string;
  title: string;
  authors: string;
  publisher: string;
  priceCents: number | null;
  required: boolean;
  status: 'proposed' | 'approved' | 'rejected';
  cancelled: boolean;
}

export interface PublicClassBooks {
  level: number;
  section: string;
  courseName: string | null;
  books: {
    subjectName: string;
    kind: 'new_adoption' | 'confirmation';
    isbn: string;
    title: string;
    authors: string;
    publisher: string;
    priceCents: number | null;
    required: boolean;
  }[];
  /** The required books, `null` when the school does not publish the prices. */
  totalCents: number | null;
}

/** Decided by the teachers' board and still standing: what may leave the school. */
function adopted(adoptions: readonly PublishableAdoption[]): PublishableAdoption[] {
  return adoptions.filter((a) => a.status === 'approved' && !a.cancelled);
}

function classOrder(a: PublishableAdoption, b: PublishableAdoption): number {
  return (
    a.level - b.level ||
    a.section.localeCompare(b.section) ||
    (a.courseName ?? '').localeCompare(b.courseName ?? '') ||
    a.subjectName.localeCompare(b.subjectName) ||
    a.title.localeCompare(b.title)
  );
}

/**
 * The adopted books by class (year of course, section, course) for the school's public page:
 * only the approved ones, never who proposed or decided them; the recommended books and the
 * prices only if the school publishes them. Nothing when the school does not publish the lists.
 */
export function publicBookLists(
  adoptions: readonly PublishableAdoption[],
  rules: TextbookPublicationRules,
): PublicClassBooks[] {
  if (!rules.published) return [];
  const books = adopted(adoptions)
    .filter((a) => rules.showRecommended || a.required)
    .sort(classOrder);
  const groups = new Map<string, PublicClassBooks>();
  for (const a of books) {
    const key = `${a.level}|${a.section}|${a.courseId ?? ''}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        level: a.level,
        section: a.section,
        courseName: a.courseName,
        books: [],
        totalCents: null,
      };
      groups.set(key, group);
    }
    group.books.push({
      subjectName: a.subjectName,
      kind: a.kind,
      isbn: a.isbn,
      title: a.title,
      authors: a.authors,
      publisher: a.publisher,
      priceCents: rules.showPrices ? a.priceCents : null,
      required: a.required,
    });
  }
  return [...groups.values()].map((g) => ({
    ...g,
    totalCents: rules.showPrices ? booksCost(g.books, null).totalCents : null,
  }));
}

const SEPARATOR_CHAR: Record<TextbookExportSeparator, ';' | ',' | '\t'> = {
  semicolon: ';',
  comma: ',',
  tab: '\t',
};

/** The header of the file of the adoptions, one row per adopted book of a class. */
export const TEXTBOOK_EXPORT_HEADER = [
  'Codice scuola',
  'Anno di corso',
  'Sezione',
  'Codice indirizzo',
  'Indirizzo',
  'Materia',
  'ISBN',
  'Autori',
  'Titolo',
  'Editore',
  'Prezzo',
  'Nuova adozione',
  'Da acquistare',
  'Consigliato',
] as const;

/**
 * The adopted books of a year as a CSV file for booksellers, publishers and the communication of
 * the adoptions: one row per book and class, the price with the decimal comma, «Sì»/«No» for a
 * new adoption, a book to buy (required) and a recommended one. The separator is the school's.
 */
export function adoptionsCsv(
  ministryCode: string,
  adoptions: readonly PublishableAdoption[],
  separator: TextbookExportSeparator,
): string {
  const yes = (v: boolean) => (v ? 'Sì' : 'No');
  const rows = adopted(adoptions)
    .sort(classOrder)
    .map((a) => [
      ministryCode,
      a.level,
      a.section,
      a.courseCode,
      a.courseName,
      a.subjectName,
      a.isbn,
      a.authors,
      a.title,
      a.publisher,
      a.priceCents === null ? null : (a.priceCents / 100).toFixed(2).replace('.', ','),
      yes(a.kind === 'new_adoption'),
      yes(a.required),
      yes(!a.required),
    ]);
  return toCsv([[...TEXTBOOK_EXPORT_HEADER], ...rows], SEPARATOR_CHAR[separator]);
}
