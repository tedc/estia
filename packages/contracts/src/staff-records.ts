import { z } from 'zod';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STAFF_QUALIFICATIONS = [
  'teacher',
  'religion_teacher',
  'principal',
  'dsga',
  'admin_assistant',
  'technical_assistant',
  'school_assistant',
  'cook',
  'nurse',
  'wardrobe_keeper',
  'farm_worker',
  'other',
  'school_operator',
  'officer',
] as const;
export const EMPLOYMENT_KINDS = [
  'permanent',
  'fixed_term_august',
  'fixed_term_june',
  'short_term',
  'other',
] as const;

export const AddStaffDegreeSchema = z.object({
  title: z.string().trim().min(3).max(300),
  institution: z.string().trim().max(300).optional(),
  year: z.number().int().min(1940).max(2100).optional(),
});
export type AddStaffDegree = z.infer<typeof AddStaffDegreeSchema>;

export const StaffContractRowSchema = z.object({
  id: z.string(),
  validFrom: z.string(),
  serviceStartOn: z.string().nullable(),
  weeklyMinutes: z.number().nullable(),
  partTimePercent: z.number(),
  qualification: z.enum(STAFF_QUALIFICATIONS).nullable(),
  employmentKind: z.enum(EMPLOYMENT_KINDS).nullable(),
  competitionClass: z.string().nullable(),
  campusId: z.string().nullable(),
  campusName: z.string().nullable(),
  serviceEndOn: z.string().nullable(),
  endReason: z.string().nullable(),
  recordedAt: z.string(),
  cancelled: z.boolean(),
  cancellationReason: z.string().nullable(),
});
export type StaffContractRow = z.infer<typeof StaffContractRowSchema>;

/** The personal file of a member of the personnel: legal position with its history, degrees, documents. */
export const StaffRecordSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  roles: z.array(z.string()),
  /** The row in force today, if any. */
  current: StaffContractRowSchema.nullable(),
  /** Every row, the newest first, cancelled ones included. */
  contracts: z.array(StaffContractRowSchema),
  degrees: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      institution: z.string().nullable(),
      year: z.number().nullable(),
    }),
  ),
  /** The fascicolo personale in the protocol, once opened. */
  file: z
    .object({
      id: z.string(),
      /** «VII/2026/3». */
      signature: z.string(),
      closed: z.boolean(),
      entries: z.array(
        z.object({
          entryId: z.string(),
          /** «0000042/2026». */
          signature: z.string(),
          registeredAt: z.string(),
          direction: z.string(),
          /** «Riservato» when the reader may not see it. */
          subject: z.string(),
        }),
      ),
    })
    .nullable(),
});
export type StaffRecord = z.infer<typeof StaffRecordSchema>;
