import { createHmac, timingSafeEqual } from 'node:crypto';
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

/**
 * Paid, refunded and cancelled as recorded; otherwise expired the day after the due date. A
 * refunded notice was paid: the payment stays in its history, with the refund beside it.
 */
export function paymentStatus(
  notice: { paid: boolean; cancelled: boolean; dueOn: string; refunded?: boolean },
  today: string,
): PaymentStatus {
  if (notice.cancelled) return 'cancelled';
  if (notice.paid) return notice.refunded ? 'refunded' : 'paid';
  return notice.dueOn < today ? 'expired' : 'to_pay';
}

export type CancelCheck = { ok: true } | { ok: false; reason: 'notice_paid' | 'notice_cancelled' };

/** A notice is cancelled once, and never after it was paid (that is a refund: `checkRefund`). */
export function checkNoticeCancellation(status: PaymentStatus): CancelCheck {
  if (status === 'paid' || status === 'refunded') return { ok: false, reason: 'notice_paid' };
  if (status === 'cancelled') return { ok: false, reason: 'notice_cancelled' };
  return { ok: true };
}

export interface PaymentSummary {
  counts: Record<PaymentStatus, number>;
  /** Still to be collected (to pay and expired), in cents. */
  outstandingCents: number;
  /** Collected through pagoPA, refunded notices included (they were paid). */
  paidCents: number;
  /** Given back to the payers: collected minus refunded is what the school keeps. */
  refundedCents: number;
}

/** How a class or a trip stands: notices by status and the amounts collected and outstanding. */
export function paymentSummary(
  notices: readonly {
    status: PaymentStatus;
    amountCents: number;
    refund?: { amountCents: number } | null;
  }[],
): PaymentSummary {
  const counts: Record<PaymentStatus, number> = {
    to_pay: 0,
    paid: 0,
    expired: 0,
    cancelled: 0,
    refunded: 0,
  };
  let outstandingCents = 0;
  let paidCents = 0;
  let refundedCents = 0;
  for (const n of notices) {
    counts[n.status] += 1;
    if (n.status === 'paid' || n.status === 'refunded') paidCents += n.amountCents;
    if (n.status === 'refunded') refundedCents += n.refund?.amountCents ?? n.amountCents;
    if (n.status === 'to_pay' || n.status === 'expired') outstandingCents += n.amountCents;
  }
  return { counts, outstandingCents, paidCents, refundedCents };
}

/**
 * The school's rules for refunds (a criterion of the Consiglio d'istituto, in its regulation of
 * the contributions): whether only part of the amount may be given back (a trip whose costs were
 * partly spent), and whether the reference of the bank transfer (CRO/TRN) is required when the
 * refund is recorded.
 */
export interface RefundPolicy {
  partialAllowed: boolean;
  transferReferenceRequired: boolean;
}

/** The register's suggestion: partial refunds allowed, the reference may be left out. */
export const DEFAULT_REFUND_POLICY: RefundPolicy = {
  partialAllowed: true,
  transferReferenceRequired: false,
};

export type RefundCheck =
  | { ok: true; amountCents: number }
  | {
      ok: false;
      reason:
        | 'notice_not_paid'
        | 'notice_cancelled'
        | 'notice_refunded'
        | 'refund_in_future'
        | 'refund_before_payment'
        | 'refund_amount_too_high'
        | 'partial_refund_not_allowed'
        | 'transfer_reference_required';
    };

/**
 * A refund is recorded once, only on a paid notice, on a day between the payment and today, for
 * at most the amount paid (the whole amount when left out), as the school's policy allows.
 * Dates are `YYYY-MM-DD` in Italy.
 */
export function checkRefund(
  notice: { status: PaymentStatus; amountCents: number; paidOn: string | null },
  refund: { refundedOn: string; amountCents?: number | null; reference?: string | null },
  today: string,
  policy: RefundPolicy,
): RefundCheck {
  if (notice.status === 'refunded') return { ok: false, reason: 'notice_refunded' };
  if (notice.status === 'cancelled') return { ok: false, reason: 'notice_cancelled' };
  if (notice.status !== 'paid' || !notice.paidOn) return { ok: false, reason: 'notice_not_paid' };
  if (refund.refundedOn > today) return { ok: false, reason: 'refund_in_future' };
  if (refund.refundedOn < notice.paidOn) return { ok: false, reason: 'refund_before_payment' };
  const amountCents = refund.amountCents ?? notice.amountCents;
  if (amountCents > notice.amountCents) return { ok: false, reason: 'refund_amount_too_high' };
  if (amountCents < notice.amountCents && !policy.partialAllowed)
    return { ok: false, reason: 'partial_refund_not_allowed' };
  if (policy.transferReferenceRequired && !refund.reference?.trim())
    return { ok: false, reason: 'transfer_reference_required' };
  return { ok: true, amountCents };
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

/** What the payment partner reports when a notice is paid: signed with the shared secret. */
export interface PaymentCallback {
  schoolId: string;
  iuv: string;
  /** ISO 8601 instant of the payment. */
  paidAt: string;
  paymentReference: string;
}

/**
 * The signature of a callback: HMAC-SHA256, hex, of the four fields joined by new lines, with
 * the secret agreed with the partner. Fields rather than the raw body, so that the JSON's
 * spacing and key order do not matter.
 */
export function paymentCallbackSignature(secret: string, callback: PaymentCallback): string {
  return createHmac('sha256', secret)
    .update(
      [callback.schoolId, callback.iuv, callback.paidAt, callback.paymentReference].join('\n'),
    )
    .digest('hex');
}

/** Whether `signature` is the one of the callback, compared in constant time. */
export function verifyPaymentCallback(
  secret: string,
  callback: PaymentCallback,
  signature: string,
): boolean {
  const expected = Buffer.from(paymentCallbackSignature(secret, callback), 'hex');
  const given = Buffer.from(signature, 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Positions open at the partner that the registro does not know: opened by a request whose
 * transaction then failed. They must be cancelled at the partner, or a family could pay them.
 */
export function orphanPositions<T extends { reference: string }>(
  atPartner: readonly T[],
  knownReferences: ReadonlySet<string>,
): T[] {
  return atPartner.filter((p) => !knownReferences.has(p.reference));
}

/** The causale of one instalment: «Viaggio a Vienna – acconto», within the 140 characters. */
export function instalmentDescription(description: string, label: string): string {
  const suffix = ` – ${label}`;
  return `${description.slice(0, PAYMENT_DESCRIPTION_MAX - suffix.length)}${suffix}`;
}

/**
 * Where a student stands with the notices of one purpose (the instalments of a trip): all paid,
 * some paid, none paid yet, or nothing to pay (all cancelled). A refunded notice was paid: the
 * debt is settled, and the refund is shown beside it.
 */
export function studentPaymentState(
  notices: readonly { status: PaymentStatus }[],
): 'paid' | 'partial' | 'to_pay' | 'none' {
  const live = notices.filter((n) => n.status !== 'cancelled');
  if (live.length === 0) return 'none';
  const paid = live.filter((n) => n.status === 'paid' || n.status === 'refunded').length;
  if (paid === live.length) return 'paid';
  return paid > 0 ? 'partial' : 'to_pay';
}
