import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

// Kept in sync with packages/domain/src/attendance.ts (a test in apps/api checks it).
export const ANNUAL_MINUTES_REASONS = [
  'reduced_timetable',
  'religion_opt_out',
  'exemption',
  'other',
] as const;

/**
 * A student's own monte ore for a school year (TT-2), set by the administration with the reason
 * and the act that decided it: the absence limit is computed on it. Never above the class one
 * (`above_class_minutes`); the reasons the school admits and whether the act is required are the
 * school's choice (`/school/personal-minutes-settings`).
 */
export const SetStudentAnnualMinutesSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  annualMinutes: z
    .number()
    .int()
    .positive()
    .max(2000 * 60),
  reason: z.enum(ANNUAL_MINUTES_REASONS),
  reference: z.string().trim().max(300).nullish(),
});

export const StudentAnnualMinutesSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  annualMinutes: z.number(),
  /** One of `ANNUAL_MINUTES_REASONS`; a client tolerates values it does not know. */
  reason: z.string(),
  reference: z.string().nullable(),
  recordedBy: z.string(),
  recordedAt: z.string(),
  /** The one the limit is computed on: the latest not cancelled of the year. */
  inForce: z.boolean(),
  cancellation: CancellationSchema,
});

export type SetStudentAnnualMinutes = z.infer<typeof SetStudentAnnualMinutesSchema>;
export type StudentAnnualMinutes = z.infer<typeof StudentAnnualMinutesSchema>;
