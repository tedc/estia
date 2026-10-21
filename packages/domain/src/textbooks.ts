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

/** The cost of the required books of a class, in cents, against a cap (`null` = no cap set). */
export function booksCost(
  books: readonly { priceCents: number | null; required: boolean }[],
  capCents: number | null,
): { totalCents: number; overCap: boolean } {
  const totalCents = books.filter((b) => b.required).reduce((s, b) => s + (b.priceCents ?? 0), 0);
  return { totalCents, overCap: capCents !== null && totalCents > capCents };
}
