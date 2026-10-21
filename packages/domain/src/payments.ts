/**
 * pagoPA payment notices (avvisi di pagamento): the debtor is the student, identified by their
 * codice fiscale; the status is computed from what the payment partner reported and the due date.
 */
import { normalizeTaxCode } from './tax-code';
import type { PaymentStatus } from './vocabulary';

/** The causale of a pagoPA position: at most 140 characters (SANP, «causaleVersamento»). */
export const PAYMENT_DESCRIPTION_MAX = 140;
/** A ceiling against typing errors: 10.000 euro. */
export const PAYMENT_MAX_AMOUNT_CENTS = 1_000_000;

export type DebtorCheck =
  | { ok: true; taxCode: string }
  | { ok: false; reason: 'debtor_tax_code_missing' | 'debtor_tax_code_invalid' };

/** pagoPA identifies the debtor by codice fiscale: without a valid one there is no notice. */
export function checkDebtor(taxCode: string | null | undefined): DebtorCheck {
  if (!taxCode?.trim()) return { ok: false, reason: 'debtor_tax_code_missing' };
  const normalized = normalizeTaxCode(taxCode);
  return normalized
    ? { ok: true, taxCode: normalized }
    : { ok: false, reason: 'debtor_tax_code_invalid' };
}

/** Paid and cancelled as recorded; otherwise expired the day after the due date. */
export function paymentStatus(
  notice: { paid: boolean; cancelled: boolean; dueOn: string },
  today: string,
): PaymentStatus {
  if (notice.cancelled) return 'cancelled';
  if (notice.paid) return 'paid';
  return notice.dueOn < today ? 'expired' : 'to_pay';
}

export type CancelCheck = { ok: true } | { ok: false; reason: 'notice_paid' | 'notice_cancelled' };

/** A notice is cancelled once, and never after it was paid (that is a refund, not modelled). */
export function checkNoticeCancellation(status: PaymentStatus): CancelCheck {
  if (status === 'paid') return { ok: false, reason: 'notice_paid' };
  if (status === 'cancelled') return { ok: false, reason: 'notice_cancelled' };
  return { ok: true };
}

export interface PaymentSummary {
  counts: Record<PaymentStatus, number>;
  /** Still to be collected (to pay and expired), in cents. */
  outstandingCents: number;
  paidCents: number;
}

/** How a class or a trip stands: notices by status and the amounts collected and outstanding. */
export function paymentSummary(
  notices: readonly { status: PaymentStatus; amountCents: number }[],
): PaymentSummary {
  const counts: Record<PaymentStatus, number> = { to_pay: 0, paid: 0, expired: 0, cancelled: 0 };
  let outstandingCents = 0;
  let paidCents = 0;
  for (const n of notices) {
    counts[n.status] += 1;
    if (n.status === 'paid') paidCents += n.amountCents;
    if (n.status === 'to_pay' || n.status === 'expired') outstandingCents += n.amountCents;
  }
  return { counts, outstandingCents, paidCents };
}

/**
 * An IUV of 17 digits for the notice codes with auxiliary digit 3: segregation code (2 digits),
 * base (13 digits) and two check digits, the remainder of «3 + segregation + base» divided by 93
 * (pagoPA specifications, «codice avviso»). `null` for digits of the wrong length.
 */
export function iuvWithCheckDigits(segregationCode: string, base: string): string | null {
  if (!/^\d{2}$/.test(segregationCode) || !/^\d{13}$/.test(base)) return null;
  const check = BigInt(`3${segregationCode}${base}`) % 93n;
  return `${segregationCode}${base}${check.toString().padStart(2, '0')}`;
}

/** The 18-digit notice code (codice avviso) of an IUV with auxiliary digit 3. */
export function noticeCodeOf(iuv: string): string {
  return `3${iuv}`;
}
