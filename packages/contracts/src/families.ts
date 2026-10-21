import { z } from 'zod';
import { CancellationSchema, DateSchema } from './common';
import { GUARDIAN_RELATIONSHIPS } from './people';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ADULT_GUARDIAN_ACCESS = ['full', 'communications_only', 'none'] as const;

export const GuardianSettingsSchema = z.object({
  adultGuardianAccess: z.enum(ADULT_GUARDIAN_ACCESS),
  adultGuardiansCanJustify: z.boolean(),
});

export const DenyGuardianAccessSchema = z.object({
  /** The court decision, as the school records it. */
  reason: z.string().trim().min(3).max(1000),
});

export const StudentGuardiansSchema = z.object({
  studentId: z.string(),
  adulthoodDate: z.string(),
  isAdult: z.boolean(),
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
  grantedBy: z.string(),
  cancellation: CancellationSchema,
});

export type GuardianSettings = z.infer<typeof GuardianSettingsSchema>;
export type DenyGuardianAccess = z.infer<typeof DenyGuardianAccessSchema>;
export type StudentGuardians = z.infer<typeof StudentGuardiansSchema>;
export type CreatePickupDelegation = z.infer<typeof CreatePickupDelegationSchema>;
export type PickupDelegation = z.infer<typeof PickupDelegationSchema>;
