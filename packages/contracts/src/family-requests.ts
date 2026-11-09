import { z } from 'zod';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';
import { CreatePickupDelegationSchema } from './families';
import { ActChannelSchema } from './paper-or-register';
import { STANDING_PERMISSION_KINDS } from './presence';

// Kept in sync with packages/domain/src/family-requests.ts (a test in apps/api checks it).
/** Who accepts the early exit asked by the family: the class teachers and the presidenza, or the presidenza. */
export const EARLY_EXIT_DECIDERS = ['class_teachers', 'presidenza'] as const;
/** How a request of the family was decided (add-only). */
export const REQUEST_DECISIONS = ['granted', 'refused'] as const;

/**
 * The school's choice for the three acts of the family (HYB-5): the pickup delegation, the
 * request of a standing permission and the request of an early exit, each in the `register`, on
 * `paper` (the office records the signed form) or `both`; who decides the early exit.
 */
export const FamilyActSettingsSchema = z.object({
  pickupDelegation: ActChannelSchema,
  standingPermission: ActChannelSchema,
  earlyExit: ActChannelSchema,
  earlyExitDeciders: z.enum(EARLY_EXIT_DECIDERS),
});
export type FamilyActSettings = z.infer<typeof FamilyActSettingsSchema>;

/**
 * A form signed on paper and recorded by the school: the guardian who signed it (or the student
 * of age, for a request of their own) and the date written on it.
 */
export const FamilyPaperSignatureSchema = z.object({
  signedBy: idOf('user'),
  signedOn: DateSchema,
});
export type FamilyPaperSignature = z.infer<typeof FamilyPaperSignatureSchema>;

/** A pickup delegation on the paper form, recorded by the office with who signed it. */
export const CreatePaperPickupDelegationSchema = CreatePickupDelegationSchema.and(
  FamilyPaperSignatureSchema,
);
export type CreatePaperPickupDelegation = z.infer<typeof CreatePaperPickupDelegationSchema>;

/**
 * A standing permission asked by the family: in the register by the guardian (or the student of
 * age), or on paper recorded by the office (`paper`). The presidenza grants or refuses it.
 */
export const CreateStandingPermissionRequestSchema = z
  .object({
    kind: z.enum(STANDING_PERMISSION_KINDS),
    /** ISO weekdays, 1 = Monday. */
    weekdays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    clockTime: ClockSchema,
    startsOn: DateSchema,
    endsOn: DateSchema,
    reason: z.string().trim().min(3).max(500),
    paper: FamilyPaperSignatureSchema.optional(),
  })
  .refine((v) => v.startsOn <= v.endsOn, {
    message: 'startsOn must not follow endsOn',
    path: ['endsOn'],
  })
  .refine((v) => new Set(v.weekdays).size === v.weekdays.length, {
    message: 'weekdays must not repeat',
    path: ['weekdays'],
  });
export type CreateStandingPermissionRequest = z.infer<typeof CreateStandingPermissionRequestSchema>;

/** How a request was decided: by whom, when, with which note. Null while it waits. */
export const RequestDecisionSchema = z
  .object({
    /** `granted` or `refused`; new values may be added. */
    decision: z.string(),
    by: z.string(),
    at: z.string(),
    note: z.string().nullable(),
  })
  .nullable();

const requestFields = {
  id: z.string(),
  studentId: z.string(),
  /** The guardian, or the student of age, who asked (who signed, on paper). */
  requestedBy: z.string(),
  /** `register` or `paper` (add-only). */
  where: z.string(),
  /** Who entered it: the family itself in the register, the school for paper. */
  recordedBy: z.string(),
  createdAt: z.string(),
  /** On paper: the date written on the form; null in the register. */
  signedOn: z.string().nullable(),
  /** `pending`, `granted`, `refused`, `withdrawn` (add-only). */
  state: z.string(),
  decision: RequestDecisionSchema,
  cancellation: CancellationSchema,
};

export const StandingPermissionRequestSchema = z.object({
  ...requestFields,
  kind: z.enum(STANDING_PERMISSION_KINDS),
  weekdays: z.array(z.number()),
  clockTime: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  reason: z.string(),
  /** The permission granted from it. */
  standingPermissionId: z.string().nullable(),
});
export type StandingPermissionRequest = z.infer<typeof StandingPermissionRequestSchema>;

/** The presidenza grants the request: the permission is made from it as asked. */
export const GrantStandingPermissionRequestSchema = z
  .object({
    countsAsDerogation: z.boolean().default(false),
    deliberationId: idOf('deliberation').optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => !v.deliberationId || v.countsAsDerogation, {
    message: 'a deliberation is cited only for a derogation',
    path: ['deliberationId'],
  });
export type GrantStandingPermissionRequest = z.infer<typeof GrantStandingPermissionRequestSchema>;

/** A request is refused with a reason the family reads. */
export const RefuseRequestSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export type RefuseRequest = z.infer<typeof RefuseRequestSchema>;

/** An early exit asked by the family for a day, in the register or on paper (`paper`). */
export const CreateEarlyExitRequestSchema = z.object({
  date: DateSchema,
  clockTime: ClockSchema,
  /** Why, if the family wants to say: never required. */
  note: z.string().trim().max(500).optional(),
  paper: FamilyPaperSignatureSchema.optional(),
});
export type CreateEarlyExitRequest = z.infer<typeof CreateEarlyExitRequestSchema>;

export const EarlyExitRequestSchema = z.object({
  ...requestFields,
  date: z.string(),
  clockTime: z.string(),
  note: z.string().nullable(),
  /** The early exit recorded under it, if any (standing). */
  attendanceEventId: z.string().nullable(),
});
export type EarlyExitRequest = z.infer<typeof EarlyExitRequestSchema>;

/** Accepting an early exit: an optional note for the family. */
export const AcceptEarlyExitRequestSchema = z.object({
  note: z.string().trim().max(500).optional(),
});
export type AcceptEarlyExitRequest = z.infer<typeof AcceptEarlyExitRequestSchema>;
