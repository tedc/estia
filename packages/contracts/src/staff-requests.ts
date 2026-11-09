import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { EMPLOYMENT_KINDS, STAFF_QUALIFICATIONS } from './staff-records';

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
  'certificate',
] as const;
export const STAFF_REQUEST_STATUSES = ['pending', 'approved', 'rejected', 'recorded'] as const;
// Kept in sync with packages/domain/src/delegations.ts and staff-requests.ts (a test checks it).
export const DELEGABLE_CAPABILITIES = ['staff_requests.decide_teachers'] as const;
export const STAFF_DECISION_GROUNDS = ['own', 'standing', 'delegation'] as const;
export const DELEGATE_ROLES = ['vice_principal', 'ds_collaborator'] as const;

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
  /** Who decided, and on what ground (PERS-5): see `StaffRequestSchema`. */
  decidedBy: z.string(),
  /**
   * One of `STAFF_DECISION_GROUNDS` (`own`, `standing`, `delegation`) today; a string so clients
   * tolerate grounds added later (golden rule 5).
   */
  decisionGround: z.string(),
  decisionDelegationId: z.string().nullable(),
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
  /**
   * Who decides, as the school chose when the request was submitted: the principal, the DSGA or
   * the vicario on the principal's delegation. Clients tolerate values added later.
   */
  deciderRole: z.enum(['principal', 'dsga', 'vice_principal']),
  status: z.enum(STAFF_REQUEST_STATUSES),
  protocolSignature: z.string(),
  submittedAt: z.string(),
  /** Who decided it: the principal, the DSGA, or the vicario on delegation (PERS-5). */
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  /**
   * On what ground (PERS-5): `own` power, the school's `standing` choice of the vicario,
   * a dated `delegation` of the principal (`decisionDelegationId`). Null before 8/11. Clients
   * tolerate values added later.
   */
  decisionGround: z.string().nullable(),
  decisionDelegationId: z.string().nullable(),
  decisionReason: z.string().nullable(),
  decisionProtocolSignature: z.string().nullable(),
  staffAbsenceId: z.string().nullable(),
  hourBankEntryId: z.string().nullable(),
  /**
   * Where it was submitted (HYB-9): `register` or `paper` (the form handed in at the office);
   * clients tolerate values added later. On paper, `submittedOn` is the day it was handed in and
   * `recordedBy` who recorded it.
   */
  channel: z.string(),
  submittedOn: z.string(),
  recordedBy: z.string().nullable(),
  /**
   * Where it was decided: `register`, `paper` (written on the form, `decidedOn` the day on it,
   * recorded by `decisionRecordedBy`), null when not decided or decided before 8/11.
   */
  decisionChannel: z.string().nullable(),
  decidedOn: z.string().nullable(),
  decisionRecordedBy: z.string().nullable(),
  /** A withdrawal by the applicant (or, for a paper request, by the office) before the decision. */
  cancellation: CancellationSchema,
  /** The decree of the absence (PERS-12), once the office issued it. */
  decreeId: z.string().nullable(),
  decreeProtocolSignature: z.string().nullable(),
});

/** The decree issued for an approved or recorded absence: protocolled outgoing, in the file. */
export const StaffDecreeIssuedSchema = z.object({
  id: z.string(),
  staffRequestId: z.string(),
  protocolSignature: z.string(),
  /** SHA-256 of the PDF, also on the protocol entry. */
  sha256: z.string(),
});
export type StaffDecreeIssued = z.infer<typeof StaffDecreeIssuedSchema>;

/**
 * The contract of a member of the personnel, as it matters for leave (PERS-4): from `validFrom`,
 * replacing the previous one. Recorded by who handles personnel matters.
 */
export const RecordStaffContractSchema = z.object({
  userId: idOf('user'),
  validFrom: DateSchema,
  /** First day of service: 30 days of ferie in the first three years. */
  serviceStartOn: DateSchema.optional(),
  /** Weekly hours of service in minutes (18 hours = 1080): the yearly ceiling of short permits. */
  weeklyMinutes: z.number().int().min(60).max(3000).optional(),
  /** Part time: the share of a full time, in percent (ferie in proportion). */
  partTimePercent: z.number().int().min(1).max(100).default(100),
  /** The legal position (PERS-8). */
  qualification: z.enum(STAFF_QUALIFICATIONS).optional(),
  employmentKind: z.enum(EMPLOYMENT_KINDS).optional(),
  /** Classe di concorso, e.g. «A-12», «B-20», «ADSS». */
  competitionClass: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{1,4}-?\d{0,3}$/, 'expected a classe di concorso like A-12')
    .optional(),
  campusId: idOf('campus').optional(),
  /** Last day of service, with the reason (end of the fixed term, retirement, transfer…). */
  serviceEndOn: DateSchema.optional(),
  endReason: z.string().trim().min(3).max(300).optional(),
});

export const LeaveBalanceQuerySchema = z.object({
  /** Someone else's balance: only who handles personnel matters. */
  userId: idOf('user').optional(),
  date: DateSchema.optional(),
});

const Allowance = z.object({ allowed: z.number(), remaining: z.number() });

/** What a person may still ask for in the school year of `date`, standing requests subtracted. */
export const LeaveBalanceSchema = z.object({
  userId: z.string(),
  schoolYear: z.object({ from: z.string(), to: z.string() }),
  holidayDays: Allowance,
  personalDays: Allowance,
  shortPermitMinutes: Allowance,
  /**
   * The counts of PERS-12 by kind of contract: the comporto of the illness in its window, the
   * days of the school year by pay, the days withheld, the ferie and the seniority lost.
   * `holidayDays.allowed` already has the ferie lost subtracted.
   */
  absences: z.object({
    /** `permanent`, `fixed_term`, `short_term`; clients tolerate values added later. */
    employmentGroup: z.string(),
    illness: z.object({
      window: z.object({ from: z.string(), to: z.string() }),
      days: z.number(),
      protectedDays: z.number(),
      remainingDays: z.number(),
      nextDayPercent: z.number(),
    }),
    illnessDaysByPay: z.array(z.object({ percent: z.number(), days: z.number() })),
    firstDaysWithheld: z.number(),
    unpaidDays: z.number(),
    holidayReductionDays: z.number(),
    seniorityReductionDays: z.number(),
  }),
});

/**
 * A request handed in on the paper form at the office (HYB-9), recorded for `applicantId` with the
 * day it was handed in (that day counts for the notice); protocolled and decided as the others.
 */
export const RecordPaperStaffRequestSchema = SubmitStaffRequestSchema.and(
  z.object({
    applicantId: idOf('user'),
    submittedOn: DateSchema,
  }),
);

/**
 * A decision written on the paper form (HYB-9): who decided (`deciderId`, who holds the power on
 * `decidedOn`) and the day written on it; recorded by the office, protocolled as the others.
 */
export const RecordPaperDecisionSchema = DecideStaffRequestSchema.and(
  z.object({
    deciderId: idOf('user'),
    decidedOn: DateSchema,
  }),
);

export type RecordPaperStaffRequest = z.infer<typeof RecordPaperStaffRequestSchema>;
export type RecordPaperDecision = z.infer<typeof RecordPaperDecisionSchema>;
export type SubmitStaffRequest = z.infer<typeof SubmitStaffRequestSchema>;
export type SubmittedStaffRequest = z.infer<typeof SubmittedStaffRequestSchema>;
export type DecideStaffRequest = z.infer<typeof DecideStaffRequestSchema>;
export type StaffRequestDecision = z.infer<typeof StaffRequestDecisionSchema>;
export type StaffRequest = z.infer<typeof StaffRequestSchema>;
export type RecordStaffContract = z.infer<typeof RecordStaffContractSchema>;
export type LeaveBalanceQuery = z.infer<typeof LeaveBalanceQuerySchema>;
export type LeaveBalance = z.infer<typeof LeaveBalanceSchema>;

/**
 * A delegation of the principal (D.Lgs. 165/2001, art. 25, c. 5, PERS-5): to a named person, for
 * one power, between two dates (inclusive), with the protocol number of the act if there is one.
 * Given by the principal only; revoked by cancellation.
 */
export const GivePrincipalDelegationSchema = z
  .object({
    delegateId: idOf('user'),
    capability: z.enum(DELEGABLE_CAPABILITIES),
    startsOn: DateSchema,
    endsOn: DateSchema,
    /** The protocol number of the written act, «0000042/2026». */
    protocolSignature: z.string().trim().min(1).max(40).optional(),
  })
  .refine((v) => v.endsOn >= v.startsOn, {
    message: 'the end cannot come before the start',
    path: ['endsOn'],
  });

export const PrincipalDelegationSchema = z.object({
  id: z.string(),
  principalId: z.string(),
  delegateId: z.string(),
  delegateName: z.string(),
  /** Clients tolerate values added later. */
  capability: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  protocolSignature: z.string().nullable(),
  /** In force today: not revoked and today between its dates. */
  inForce: z.boolean(),
  createdAt: z.string(),
  /** The revocation. */
  cancellation: CancellationSchema,
});

export type GivePrincipalDelegation = z.infer<typeof GivePrincipalDelegationSchema>;
export type PrincipalDelegation = z.infer<typeof PrincipalDelegationSchema>;
