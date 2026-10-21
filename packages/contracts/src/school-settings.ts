import { z } from 'zod';
import { RoleSchema } from './me';

/**
 * Criteria of the school about grades, set by the presidenza after the collegio docenti decides.
 * `passMark`: the average below which a subject is flagged during the year (cockpit, family,
 * class figures); the final scrutinio keeps the legal 6.
 */
export const GradeSettingsSchema = z.object({
  passMark: z.number().min(1).max(10).multipleOf(0.05),
});

export type GradeSettings = z.infer<typeof GradeSettingsSchema>;

/**
 * How the personnel may sign in: the roles for which the school turns the school's password off
 * (SPID or CIE only). Families never have a password.
 */
export const SignInSettingsSchema = z.object({
  passwordDisabledFor: z.array(RoleSchema).max(30),
});
export type SignInSettings = z.infer<typeof SignInSettingsSchema>;
