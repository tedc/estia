import { z } from 'zod';
import { DateSchema, idOf } from './common';

export const CreateTimetableEntrySchema = z
  .object({
    teachingId: idOf('teaching'),
    /** ISO weekday: 1 = Monday … 7 = Sunday. */
    weekday: z.number().int().min(1).max(7),
    slot: z.number().int().min(1).max(12),
    durationMinutes: z.number().int().min(1).max(240).default(60),
    validFrom: DateSchema,
    validTo: DateSchema.optional(),
  })
  .refine((v) => !v.validTo || v.validFrom <= v.validTo, {
    message: 'validFrom must not follow validTo',
    path: ['validTo'],
  });

export const EndTimetableEntrySchema = z.object({ validTo: DateSchema });

export const TimetableEntrySchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  teachingId: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  teacherId: z.string(),
  teacherName: z.string(),
  weekday: z.number(),
  slot: z.number(),
  durationMinutes: z.number(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
});

/** The timetable of a class valid on a date, and the annual minutes it gives. */
export const ClassTimetableSchema = z.object({
  classGroupId: z.string(),
  on: z.string(),
  entries: z.array(TimetableEntrySchema),
  weeklyMinutes: z.number(),
  /** Weekly minutes × 33 teaching weeks; the class's typed number when there is no timetable. */
  annualMinutes: z.number().nullable(),
  annualMinutesSource: z.enum(['timetable', 'class', 'none']),
});

export type CreateTimetableEntry = z.infer<typeof CreateTimetableEntrySchema>;
export type EndTimetableEntry = z.infer<typeof EndTimetableEntrySchema>;
export type TimetableEntryResponse = z.infer<typeof TimetableEntrySchema>;
export type ClassTimetable = z.infer<typeof ClassTimetableSchema>;
