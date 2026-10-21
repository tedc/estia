import { z } from 'zod';
import { DateSchema } from './common';

export const OfficeTodayQuerySchema = z.object({
  date: DateSchema.optional(),
  /** Absences waiting for a justification for more than this many days (default 5). */
  olderThanDays: z.coerce.number().int().min(1).max(60).default(5),
});

/** The office's day: what is missing for the register to work, school-wide. */
export const OfficeTodaySchema = z.object({
  date: z.string(),
  /** The day before `date`: hours in the timetable not signed, by class. */
  unsignedYesterday: z.object({
    date: z.string(),
    classes: z.array(
      z.object({
        classGroupId: z.string(),
        className: z.string(),
        expected: z.number(),
        signed: z.number(),
      }),
    ),
  }),
  /** Absences, late entries and early exits still to justify after `olderThanDays` days. */
  lateJustifications: z.array(
    z.object({
      attendanceEventId: z.string(),
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      classGroupId: z.string().nullable(),
      date: z.string(),
      days: z.number(),
    }),
  ),
  /** Guardians who never signed in (no session, no SPID or CIE account yet). */
  guardiansWithoutFirstAccess: z.array(
    z.object({ userId: z.string(), displayName: z.string(), email: z.string() }),
  ),
  /** Classes of the current year without a designated coordinator. */
  classesWithoutCoordinator: z.array(z.object({ classGroupId: z.string(), className: z.string() })),
});

export type OfficeTodayQuery = z.infer<typeof OfficeTodayQuerySchema>;
export type OfficeToday = z.infer<typeof OfficeTodaySchema>;
