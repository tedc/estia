import { z } from 'zod';
import { DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ENROLLMENT_END_REASONS = [
  'transferred',
  'withdrawn',
  'class_change',
  'year_end',
  'other',
] as const;
export const IMPORT_KINDS = ['students', 'guardians', 'teachers'] as const;

export const ChangeClassSchema = z.object({
  classGroupId: idOf('classGroup'),
  /** First day in the new class; the old enrollment ends the day before. */
  from: DateSchema,
});

export const EnrollmentHistorySchema = z.array(
  z.object({
    id: z.string(),
    classGroupId: z.string(),
    className: z.string(),
    schoolYearLabel: z.string(),
    startsOn: z.string(),
    endsOn: z.string().nullable(),
    endReason: z.enum(ENROLLMENT_END_REASONS).nullable(),
    destination: z.string().nullable(),
  }),
);

export const RolloverRequestSchema = z
  .object({
    label: z.string().regex(/^\d{4}\/\d{2}$/, 'expected e.g. 2027/28'),
    startsOn: DateSchema,
    endsOn: DateSchema,
    /** Copy the teaching posts to the new classes (from the same section, one level below). */
    copyTeachings: z.boolean().default(false),
    /** Also copy their timetable hours, valid from the first day of the new year. */
    copyTimetable: z.boolean().default(false),
  })
  .refine((v) => v.startsOn < v.endsOn, {
    message: 'startsOn must precede endsOn',
    path: ['endsOn'],
  })
  .refine((v) => !v.copyTimetable || v.copyTeachings, {
    message: 'the timetable is copied with the teaching posts',
    path: ['copyTimetable'],
  });

export const RolloverPlanSchema = z.object({
  label: z.string(),
  classes: z.array(z.object({ level: z.number(), section: z.string() })),
  moves: z.array(
    z.object({
      studentId: z.string(),
      studentName: z.string(),
      fromClass: z.string(),
      toClass: z.string(),
      repeats: z.boolean(),
    }),
  ),
  graduating: z.array(z.object({ studentId: z.string(), studentName: z.string() })),
  /** With `copyTeachings`: what each new class receives, and from which class. */
  copies: z.array(
    z.object({
      toClass: z.string(),
      fromClass: z.string(),
      teachings: z.number(),
      timetableEntries: z.number(),
    }),
  ),
  /** Without a final outcome: the passage is refused while there are any. */
  pending: z.array(
    z.object({ studentId: z.string(), studentName: z.string(), fromClass: z.string() }),
  ),
});

export const RolloverResultSchema = z.object({
  schoolYearId: z.string(),
  classes: z.number(),
  enrollments: z.number(),
  teachings: z.number(),
  timetableEntries: z.number(),
});

export const ImportRequestSchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  /** The CSV text, header first (`;` or `,`); see `IMPORT_COLUMNS` in the domain. */
  csv: z.string().min(1).max(2_000_000),
  /** For students: the school year whose classes the `classe` column names. */
  schoolYearId: idOf('schoolYear').optional(),
  /** First day of the enrollments created for students with a class. */
  enrolledFrom: DateSchema.optional(),
});

export const ImportPreviewSchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  missingColumns: z.array(z.string()),
  rows: z.number(),
  valid: z.number(),
  errors: z.array(z.object({ line: z.number(), messages: z.array(z.string()) })),
});

export const ImportResultSchema = z.object({
  kind: z.enum(IMPORT_KINDS),
  created: z.number(),
  skipped: z.number(),
});

export type ChangeClass = z.infer<typeof ChangeClassSchema>;
export type EnrollmentHistory = z.infer<typeof EnrollmentHistorySchema>;
export type RolloverRequest = z.infer<typeof RolloverRequestSchema>;
export type RolloverPlanResponse = z.infer<typeof RolloverPlanSchema>;
export type RolloverResult = z.infer<typeof RolloverResultSchema>;
export type ImportRequest = z.infer<typeof ImportRequestSchema>;
export type ImportPreview = z.infer<typeof ImportPreviewSchema>;
export type ImportResult = z.infer<typeof ImportResultSchema>;
