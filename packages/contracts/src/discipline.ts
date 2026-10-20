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
