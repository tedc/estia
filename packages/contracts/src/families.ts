import { z } from 'zod';
import { CancellationSchema, DateSchema } from './common';
import { GUARDIAN_RELATIONSHIPS } from './people';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ADULT_GUARDIAN_ACCESS = ['full', 'communications_only', 'none'] as const;

export const GuardianSettingsSchema = z.object({
  adultGuardianAccess: z.enum(ADULT_GUARDIAN_ACCESS),
  adultGuardiansCanJustify: z.boolean(),
  /**
   * Whether the student of age chooses, area by area, what their guardians still see; their
   * choice replaces `adultGuardianAccess` for them. Always in the answer; omitted in a request,
   * it stays as it is (true by default).
   */
  adultStudentsChoose: z.boolean().optional(),
});

/** The choice of a student of age: `record` = grades, attendance, notes, documents, meetings. */
export const GuardianConsentSchema = z.object({
  record: z.boolean(),
  communications: z.boolean(),
});

/** The choice in force, with when it was made; `null` = the school's rule applies. */
export const StudentConsentSchema = GuardianConsentSchema.extend({
  id: z.string(),
  decidedAt: z.string(),
}).nullable();

/** What the student of age sees on their page: the school's rule and their own choice. */
export const GuardianConsentStateSchema = z.object({
  studentId: z.string(),
  adulthoodDate: z.string(),
  isAdult: z.boolean(),
  /** Whether the school lets students of age choose. */
  studentsChoose: z.boolean(),
  /** The school's rule, which applies until the student chooses. */
  schoolDefault: z.enum(ADULT_GUARDIAN_ACCESS),
  studentConsent: StudentConsentSchema,
  /** Earlier choices, latest first: they stay, as acts. */
  history: z.array(GuardianConsentSchema.extend({ id: z.string(), decidedAt: z.string() })),
});

export const DenyGuardianAccessSchema = z.object({
  /** The court decision, as the school records it. */
  reason: z.string().trim().min(3).max(1000),
});

export const StudentGuardiansSchema = z.object({
  studentId: z.string(),
  adulthoodDate: z.string(),
  isAdult: z.boolean(),
  /** The student's own account, if any: a student of age may sign for themselves (HYB-10). */
  studentUserId: z.string().nullable(),
  /**
   * The student's own choice once of age, if the school lets them choose; `null` = the school's
   * rule applies.
   */
  studentConsent: StudentConsentSchema,
  guardians: z.array(
    z.object({
      guardianshipId: z.string(),
      userId: z.string(),
      displayName: z.string(),
      relationship: z.enum(GUARDIAN_RELATIONSHIPS),
      canJustify: z.boolean(),
      receivesCommunications: z.boolean(),
      /** Shown to the administration only: teachers never see an excluded guardian. */
      accessDenied: z.boolean(),
      accessDeniedReason: z.string().nullable(),
    }),
  ),
});

export const CreatePickupDelegationSchema = z
  .object({
    delegateName: z.string().trim().min(3).max(200),
    identityDocument: z.string().trim().min(3).max(200),
    validFrom: DateSchema,
    validTo: DateSchema.optional(),
  })
  .refine((v) => !v.validTo || v.validFrom <= v.validTo, {
    message: 'validFrom must not follow validTo',
    path: ['validTo'],
  });

export const PickupDelegationSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  delegateName: z.string(),
  identityDocument: z.string(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  /** Who entered it: the guardian in the register, the office for a paper form. */
  grantedBy: z.string(),
  /**
   * A paper form recorded by the office (HYB-5): the guardian who signed it and the date on it;
   * null for a delegation given in the register. Absent from older servers.
   */
  paper: z.object({ signedBy: z.string(), signedOn: z.string() }).nullable().optional(),
  cancellation: CancellationSchema,
});

export type GuardianSettings = z.infer<typeof GuardianSettingsSchema>;
export type GuardianConsent = z.infer<typeof GuardianConsentSchema>;
export type GuardianConsentState = z.infer<typeof GuardianConsentStateSchema>;
export type DenyGuardianAccess = z.infer<typeof DenyGuardianAccessSchema>;
export type StudentGuardians = z.infer<typeof StudentGuardiansSchema>;
export type CreatePickupDelegation = z.infer<typeof CreatePickupDelegationSchema>;
export type PickupDelegation = z.infer<typeof PickupDelegationSchema>;
