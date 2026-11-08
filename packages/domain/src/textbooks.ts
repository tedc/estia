/**
 * Textbooks: ISBN checked by its check digit (ISBN-10 or ISBN-13, kept as ISBN-13), adoptions
 * proposed by the teachers and decided by the teachers' board.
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
