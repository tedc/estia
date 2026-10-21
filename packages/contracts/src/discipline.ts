import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DISCIPLINARY_BODIES = ['class_council', 'school_council'] as const;
export const DISCIPLINARY_MEASURE_KINDS = [
  'warning',
  'suspension',
  'suspension_with_attendance',
  'community_service',
  'other',
] as const;

export const CreateDisciplinaryMeasureSchema = z.object({
  studentId: idOf('student'),
  body: z.enum(DISCIPLINARY_BODIES),
  kind: z.enum(DISCIPLINARY_MEASURE_KINDS),
  decidedOn: DateSchema,
  startsOn: DateSchema.optional(),
  endsOn: DateSchema.optional(),
  /** Days of suspension: required for the suspensions, and only there. */
  days: z.number().int().min(1).max(365).optional(),
  description: z.string().trim().min(3).max(4000),
  /** Disciplinary notes of the student's class the measure follows. */
  noteIds: z.array(idOf('note')).max(50).default([]),
});

export const DisciplinaryMeasureSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  body: z.enum(DISCIPLINARY_BODIES),
  kind: z.enum(DISCIPLINARY_MEASURE_KINDS),
  decidedOn: z.string(),
  startsOn: z.string().nullable(),
  endsOn: z.string().nullable(),
  days: z.number().nullable(),
  description: z.string(),
  noteIds: z.array(z.string()),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

export type CreateDisciplinaryMeasure = z.infer<typeof CreateDisciplinaryMeasureSchema>;
export type DisciplinaryMeasure = z.infer<typeof DisciplinaryMeasureSchema>;

/** An appeal to the organo di garanzia, filed by a guardian or by the student of age. */
export const FileAppealSchema = z.object({
  grounds: z.string().trim().min(10).max(4000),
});
/** The decision of the organo di garanzia, once. */
export const DecideAppealSchema = z.object({
  outcome: z.enum(['accepted', 'rejected']),
  decidedOn: DateSchema,
  reason: z.string().trim().min(3).max(2000),
});
export const AppealSchema = z.object({
  id: z.string(),
  measureId: z.string(),
  filedOn: z.string(),
  filedBy: z.string(),
  grounds: z.string(),
  outcome: z.enum(['accepted', 'rejected']).nullable(),
  decidedOn: z.string().nullable(),
  decisionReason: z.string().nullable(),
  cancellation: CancellationSchema,
});
export type FileAppeal = z.infer<typeof FileAppealSchema>;
export type DecideAppeal = z.infer<typeof DecideAppealSchema>;
export type Appeal = z.infer<typeof AppealSchema>;
