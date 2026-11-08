import { z } from 'zod';
import { ClockSchema, DateSchema, idOf } from './common';

export const CreateTimetableEntrySchema = z
  .object({
    teachingId: idOf('teaching'),
    /** ISO weekday: 1 = Monday … 7 = Sunday. */
    weekday: z.number().int().min(1).max(7),
    slot: z.number().int().min(1).max(12),
    durationMinutes: z.number().int().min(1).max(240).default(60),
    validFrom: DateSchema,
    validTo: DateSchema.optional(),
    /** The room or laboratory where the hour is held: then it cannot be booked. */
    resourceId: idOf('resource').optional(),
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
  resourceId: z.string().nullable(),
});

/** A teacher's own week across their classes, valid on a date. */
export const MyTimetableSchema = z.object({
  on: z.string(),
  entries: z.array(TimetableEntrySchema.extend({ className: z.string() })),
  weeklyMinutes: z.number(),
});
export type MyTimetable = z.infer<typeof MyTimetableSchema>;

/** The timetable of a class valid on a date, and the annual minutes it gives. */
export const ClassTimetableSchema = z.object({
  classGroupId: z.string(),
  on: z.string(),
  entries: z.array(TimetableEntrySchema),
  weeklyMinutes: z.number(),
  /** Weekly minutes × 33 teaching weeks; the class's typed number when there is no timetable. */
  annualMinutes: z.number().nullable(),
  annualMinutesSource: z.enum(['timetable', 'calendar', 'class', 'none']),
});

/**
 * A timetable file from a timetabling program: CSV with `classe;giorno;ora;materia;docente`
 * (and optionally `durata`), valid from a date. Previewed first, then applied all or nothing.
 */
export const TimetableImportSchema = z.object({
  csv: z.string().min(1).max(2_000_000),
  validFrom: DateSchema,
});
export const TimetableImportPreviewSchema = z.object({
  missingColumns: z.array(z.string()),
  rows: z.number(),
  valid: z.number(),
  errors: z.array(z.object({ line: z.number(), messages: z.array(z.string()) })),
});
export const TimetableImportResultSchema = z.object({ created: z.number() });

/** A slot of the bell schedule (orario delle ore), valid between two dates. */
export const CreateSlotTimeSchema = z
  .object({
    slot: z.number().int().min(1).max(12),
    startsAt: ClockSchema,
    endsAt: ClockSchema,
    validFrom: DateSchema,
    validTo: DateSchema.optional(),
    /** A plesso with its own bell times; omitted = the whole school. */
    campusId: idOf('campus').optional(),
  })
  .refine((v) => v.startsAt < v.endsAt, {
    message: 'startsAt must precede endsAt',
    path: ['endsAt'],
  })
  .refine((v) => !v.validTo || v.validFrom <= v.validTo, {
    message: 'validFrom must not follow validTo',
    path: ['validTo'],
  });

export const SlotTimeSchema = z.object({
  id: z.string(),
  slot: z.number(),
  startsAt: z.string(),
  endsAt: z.string(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  campusId: z.string().nullable().optional(),
});

export type CreateSlotTime = z.infer<typeof CreateSlotTimeSchema>;
export type SlotTime = z.infer<typeof SlotTimeSchema>;
export type CreateTimetableEntry = z.infer<typeof CreateTimetableEntrySchema>;
export type EndTimetableEntry = z.infer<typeof EndTimetableEntrySchema>;
export type TimetableEntryResponse = z.infer<typeof TimetableEntrySchema>;
export type ClassTimetable = z.infer<typeof ClassTimetableSchema>;
export type TimetableImport = z.infer<typeof TimetableImportSchema>;
export type TimetableImportPreview = z.infer<typeof TimetableImportPreviewSchema>;
export type TimetableImportResult = z.infer<typeof TimetableImportResultSchema>;
