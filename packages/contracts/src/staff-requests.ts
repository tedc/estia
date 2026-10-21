import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STAFF_REQUEST_KINDS = [
  'holiday',
  'paid_permit',
  'personal_permit',
  'short_permit',
  'law_104_permit',
  'union_permit',
  'leave',
  'illness',
  'strike',
] as const;
export const STAFF_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'recorded'] as const;

const SlotSchema = z.number().int().min(1).max(12);

/**
 * A request of the personnel desk. Hours (`fromSlot`–`toSlot`) only for one day, and required
 * for a short permit with the minutes to recover. An illness notice carries at most the number of
 * the telematic certificate, never a reason or the diagnosis; a strike may cite the circular that
 * asked for the adhesion.
 */
export const SubmitStaffRequestSchema = z
  .object({
    kind: z.enum(STAFF_REQUEST_KINDS),
    startsOn: DateSchema,
    endsOn: DateSchema,
    fromSlot: SlotSchema.optional(),
    toSlot: SlotSchema.optional(),
    minutes: z.number().int().min(1).max(600).optional(),
    reason: z.string().trim().min(2).max(1000).optional(),
    certificateProtocol: z
      .string()
      .trim()
      .regex(/^[0-9A-Za-z-]{4,40}$/, 'expected the number of the certificate')
      .optional(),
    communicationId: idOf('communication').optional(),
  })
  .refine((v) => !(v.reason && (v.kind === 'illness' || v.kind === 'law_104_permit')), {
    message: 'no reason for an illness or a permit of L. 104/1992',
    path: ['reason'],
  })
  .refine((v) => !v.certificateProtocol || v.kind === 'illness', {
    message: 'the certificate is of an illness',
    path: ['certificateProtocol'],
  })
  .refine((v) => !v.communicationId || v.kind === 'strike', {
    message: 'the circular is of a strike',
    path: ['communicationId'],
  });

export const SubmittedStaffRequestSchema = z.object({
  id: z.string(),
  status: z.enum(STAFF_REQUEST_STATUSES),
  /** The incoming protocol number, «0000012/2026». */
  protocolSignature: z.string(),
  /** The staff absence recorded at once (illness, strike). */
  staffAbsenceId: z.string().nullable(),
});

/** The decision: a reason is required to reject. */
export const DecideStaffRequestSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    reason: z.string().trim().min(2).max(1000).optional(),
  })
  .refine((v) => v.status === 'approved' || v.reason !== undefined, {
    message: 'a reason is required to reject',
    path: ['reason'],
  });

export const StaffRequestDecisionSchema = z.object({
  id: z.string(),
  status: z.enum(['approved', 'rejected']),
  protocolSignature: z.string(),
  staffAbsenceId: z.string().nullable(),
  hourBankEntryId: z.string().nullable(),
});

export const StaffRequestSchema = z.object({
  id: z.string(),
  applicantId: z.string(),
  applicantName: z.string(),
  kind: z.enum(STAFF_REQUEST_KINDS),
  startsOn: z.string(),
  endsOn: z.string(),
  fromSlot: z.number().nullable(),
  toSlot: z.number().nullable(),
  minutes: z.number().nullable(),
  reason: z.string().nullable(),
  certificateProtocol: z.string().nullable(),
  communicationId: z.string().nullable(),
  /** Who decides: the principal (teachers, DSGA) or the DSGA (ATA personnel). */
  deciderRole: z.enum(['principal', 'dsga']),
  status: z.enum(STAFF_REQUEST_STATUSES),
  protocolSignature: z.string(),
  submittedAt: z.string(),
  decidedAt: z.string().nullable(),
  decisionReason: z.string().nullable(),
  decisionProtocolSignature: z.string().nullable(),
  staffAbsenceId: z.string().nullable(),
  hourBankEntryId: z.string().nullable(),
  /** A withdrawal by the applicant before the decision. */
  cancellation: CancellationSchema,
});

export type SubmitStaffRequest = z.infer<typeof SubmitStaffRequestSchema>;
export type SubmittedStaffRequest = z.infer<typeof SubmittedStaffRequestSchema>;
export type DecideStaffRequest = z.infer<typeof DecideStaffRequestSchema>;
export type StaffRequestDecision = z.infer<typeof StaffRequestDecisionSchema>;
export type StaffRequest = z.infer<typeof StaffRequestSchema>;
