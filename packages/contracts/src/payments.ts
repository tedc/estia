import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const PAYMENT_PURPOSES = ['contribution', 'trip', 'insurance', 'other'] as const;
export const PAYMENT_STATUSES = ['to_pay', 'paid', 'expired', 'cancelled', 'refunded'] as const;

/** Who the notices are for: one position per student. */
export const PaymentRecipientsSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('student'), studentId: idOf('student') }),
  /** Every student enrolled in the class today. */
  z.object({ kind: z.literal('class'), classGroupId: idOf('classGroup') }),
  /** Every standing participant of the trip given as `fieldTripId`. */
  z.object({ kind: z.literal('trip_participants') }),
]);

export const CreatePaymentNoticesSchema = z.object({
  recipients: PaymentRecipientsSchema,
  purpose: z.enum(PAYMENT_PURPOSES),
  /** The causale the family sees in the payment app: at most 140 characters for pagoPA. */
  description: z.string().trim().min(3).max(140),
  amountCents: z.number().int().min(1).max(1_000_000),
  dueOn: DateSchema,
  /** The field trip or study trip the payment is for. */
  fieldTripId: idOf('fieldTrip').optional(),
});

/** Acconto e saldo (or more instalments): one notice per instalment and student. */
export const CreateInstalmentsSchema = z.object({
  recipients: PaymentRecipientsSchema,
  purpose: z.enum(PAYMENT_PURPOSES),
  description: z.string().trim().min(3).max(120),
  fieldTripId: idOf('fieldTrip').optional(),
  instalments: z
    .array(
      z.object({
        label: z.string().trim().min(2).max(20),
        amountCents: z.number().int().min(1).max(1_000_000),
        dueOn: DateSchema,
      }),
    )
    .min(2)
    .max(6),
});
export type CreateInstalments = z.infer<typeof CreateInstalmentsSchema>;

export const CreatedPaymentNoticesSchema = z.object({ ids: z.array(z.string()) });

export const PaymentNoticeSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  classGroupId: z.string().nullable(),
  fieldTripId: z.string().nullable(),
  purpose: z.enum(PAYMENT_PURPOSES),
  description: z.string(),
  amountCents: z.number(),
  dueOn: z.string(),
  /** What to pay with in a pagoPA channel (app IO, bank, PSP): the notice code and the IUV. */
  noticeCode: z.string(),
  iuv: z.string(),
  /** Clients tolerate statuses they do not know yet. */
  status: z.enum(PAYMENT_STATUSES),
  paidAt: z.string().nullable(),
  /** The identifier of the payment the partner reported (receipt). */
  paymentReference: z.string().nullable(),
  createdAt: z.string(),
  cancellation: CancellationSchema,
  /** The refund of a paid notice (PAG-6), or null: the payment stays, the refund beside it. */
  refund: z
    .object({
      /** The day of the bank transfer to the payer. */
      refundedOn: z.string(),
      amountCents: z.number(),
      reason: z.string(),
      /** The reference of the transfer (CRO/TRN), when given. */
      reference: z.string().nullable(),
      refundedBy: z.string(),
      /** When it was recorded. */
      refundedAt: z.string(),
    })
    .nullable(),
});

/**
 * The refund of a paid notice (PAG-6): the money goes back to the payer by bank transfer, outside
 * pagoPA. The whole amount when `amountCents` is left out; part of it only if the school allows.
 */
export const RefundRequestSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  refundedOn: DateSchema,
  amountCents: z.number().int().min(1).max(1_000_000).optional(),
  /** The reference of the bank transfer (CRO/TRN): required if the school says so. */
  reference: z.string().trim().min(1).max(80).optional(),
});
export type RefundRequest = z.infer<typeof RefundRequestSchema>;

export const PaymentSummarySchema = z.object({
  counts: z.object({
    to_pay: z.number(),
    paid: z.number(),
    expired: z.number(),
    cancelled: z.number(),
    refunded: z.number(),
  }),
  outstandingCents: z.number(),
  /** Collected through pagoPA, refunded notices included. */
  paidCents: z.number(),
  /** Given back to the payers (PAG-6). */
  refundedCents: z.number(),
});

export const ClassPaymentsSchema = z.object({
  classGroupId: z.string(),
  notices: z.array(PaymentNoticeSchema),
  summary: PaymentSummarySchema,
});

/** The payments of a field trip, student by student. */
export const TripPaymentsSchema = z.object({
  fieldTripId: z.string(),
  students: z.array(
    z.object({
      studentId: z.string(),
      studentName: z.string(),
      /** Clients tolerate states they do not know yet. */
      state: z.enum(['paid', 'partial', 'to_pay', 'none']),
      notices: z.array(PaymentNoticeSchema),
    }),
  ),
  summary: PaymentSummarySchema,
});
export type TripPayments = z.infer<typeof TripPaymentsSchema>;

/** Development only (fake driver): the payment as the partner would report it. */
export const SimulatePaymentSchema = z.object({
  paidAt: z.iso.datetime({ offset: true }).optional(),
});

export type PaymentRecipients = z.infer<typeof PaymentRecipientsSchema>;
export type CreatePaymentNotices = z.infer<typeof CreatePaymentNoticesSchema>;
export type CreatedPaymentNotices = z.infer<typeof CreatedPaymentNoticesSchema>;
export type PaymentNotice = z.infer<typeof PaymentNoticeSchema>;
export type ClassPayments = z.infer<typeof ClassPaymentsSchema>;
export type SimulatePayment = z.infer<typeof SimulatePaymentSchema>;

/** The payment partner reports a payment; `signature` in the `x-signature` header. */
export const PaymentCallbackSchema = z.object({
  schoolId: idOf('school'),
  iuv: z.string().regex(/^[0-9A-Za-z]{1,35}$/),
  paidAt: z.iso.datetime({ offset: true }),
  paymentReference: z.string().trim().min(1).max(100),
});
export type PaymentCallbackBody = z.infer<typeof PaymentCallbackSchema>;

/** What a reconciliation did: payments recorded, orphan positions cancelled at the partner. */
export const ReconciliationSchema = z.object({
  checked: z.number(),
  paid: z.number(),
  orphansCancelled: z.number(),
});
export type Reconciliation = z.infer<typeof ReconciliationSchema>;

const CreditorSchema = z.object({
  name: z.string(),
  taxCode: z.string(),
  cbillCode: z.string().nullable(),
  info: z.string().nullable(),
});

const DebtorSchema = z.object({ name: z.string(), taxCode: z.string() });

/**
 * The printable pagoPA notice (PAG-3), as data: `GET /payment-notices/:id/document?format=json`;
 * without `format` the same notice is a PDF to print or keep. `qrPayload` is what the payment
 * apps read; `qrRows` is its QR code, one string of «1» (dark) and «0» per row, without margin.
 */
export const PaymentNoticeDocumentSchema = z.object({
  id: z.string(),
  creditor: CreditorSchema,
  debtor: DebtorSchema,
  description: z.string(),
  amountCents: z.number(),
  dueOn: z.string(),
  noticeCode: z.string(),
  iuv: z.string(),
  qrPayload: z.string(),
  qrRows: z.array(z.string()),
  issuedAt: z.string(),
});
export type PaymentNoticeDocument = z.infer<typeof PaymentNoticeDocumentSchema>;

/**
 * The receipt of a paid notice (`GET /payment-notices/:id/receipt`, PDF or `?format=json`): what
 * the school recorded from the payment partner. The ricevuta telematica of pagoPA stays the
 * payer's proof at their payment channel. The creditor's codice fiscale is null if the school has
 * not set it yet.
 */
export const PaymentReceiptSchema = z.object({
  id: z.string(),
  creditor: CreditorSchema.extend({ taxCode: z.string().nullable() }),
  debtor: DebtorSchema,
  description: z.string(),
  amountCents: z.number(),
  noticeCode: z.string(),
  iuv: z.string(),
  paidAt: z.string(),
  paymentReference: z.string().nullable(),
  recordedAt: z.string().nullable(),
});
export type PaymentReceipt = z.infer<typeof PaymentReceiptSchema>;

/** `?format=json` gives the data of a printable document instead of its PDF. */
export const PaymentDocumentQuerySchema = z.object({
  format: z.enum(['pdf', 'json']).default('pdf'),
});
export type PaymentDocumentQuery = z.infer<typeof PaymentDocumentQuerySchema>;
