/**
 * Textbooks: ISBN checked by its check digit (ISBN-10 or ISBN-13, kept as ISBN-13), adoptions
 * proposed by the teachers and decided by the teachers' board, published by class and exported.
 */

import { toCsv } from './csv';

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
