import { z } from 'zod';
import { idOf } from './common';
import { ExtraHoursSettingsSchema } from './school-settings';

/** YYYY-MM: a month of the extra hours. */
export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'expected YYYY-MM');

/** The months of the extra hours (PERS-14), at most 24; one person, or everyone. */
export const ExtraHoursQuerySchema = z.object({
  from: MonthSchema,
  to: MonthSchema,
  userId: idOf('user').optional(),
});
export type ExtraHoursQuery = z.infer<typeof ExtraHoursQuerySchema>;

/** The extra hours of one teacher in one month, in minutes, as the school's rules count them. */
export const ExtraHoursRowSchema = z.object({
  userId: z.string(),
  displayName: z.string(),
  month: z.string(),
  substitutions: z.number().int(),
  substitutionMinutes: z.number().int(),
  supportMinutes: z.object({
    recovery_course: z.number().int(),
    help_desk: z.number().int(),
    enrichment: z.number().int(),
  }),
  totalMinutes: z.number().int(),
});
export type ExtraHoursRow = z.infer<typeof ExtraHoursRowSchema>;

/** The extra hours of a range of months, with the school's rules they were counted with. */
export const ExtraHoursReportSchema = z.object({
  from: z.string(),
  to: z.string(),
  rules: ExtraHoursSettingsSchema,
  rows: z.array(ExtraHoursRowSchema),
});
export type ExtraHoursReport = z.infer<typeof ExtraHoursReportSchema>;
