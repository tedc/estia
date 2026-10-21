import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const PAYMENT_PURPOSES = ['contribution', 'trip', 'insurance', 'other'] as const;
export const PAYMENT_STATUSES = ['to_pay', 'paid', 'expired', 'cancelled'] as const;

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
});

export const PaymentSummarySchema = z.object({
  counts: z.object({
    to_pay: z.number(),
    paid: z.number(),
    expired: z.number(),
    cancelled: z.number(),
  }),
  outstandingCents: z.number(),
  paidCents: z.number(),
});

export const ClassPaymentsSchema = z.object({
  classGroupId: z.string(),
  notices: z.array(PaymentNoticeSchema),
  summary: PaymentSummarySchema,
});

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
