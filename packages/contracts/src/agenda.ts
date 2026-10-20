import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ASSESSMENT_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;

export const PlanAssessmentSchema = z.object({
  classGroupId: idOf('classGroup'),
  subjectId: idOf('subject'),
  date: DateSchema,
  kind: z.enum(ASSESSMENT_KINDS),
  description: z.string().trim().max(2000).default(''),
});

export const AssessmentConflictSchema = z.discriminatedUnion('rule', [
  z.object({ rule: z.literal('per_day'), limit: z.number(), count: z.number(), date: z.string() }),
  z.object({
    rule: z.literal('per_week'),
    limit: z.number(),
    count: z.number(),
    from: z.string(),
    to: z.string(),
  }),
]);

/** What `POST /assessments/check` answers: saving would be refused when `ok` is false. */
export const AssessmentCheckSchema = z.object({
  ok: z.boolean(),
  limits: z.object({ maxPerDay: z.number(), maxPerWeek: z.number().nullable() }),
  conflicts: z.array(AssessmentConflictSchema),
});

export const AssessmentSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  subjectId: z.string(),
  teacherId: z.string(),
  date: z.string(),
  kind: z.enum(ASSESSMENT_KINDS),
  description: z.string(),
  cancellation: CancellationSchema,
});

/** Homework as written with the lesson (`lessons.homework`): `date` is when it was assigned. */
export const HomeworkSchema = z.object({
  lessonId: z.string(),
  classGroupId: z.string(),
  subjectId: z.string(),
  date: z.string(),
  slot: z.number(),
  homework: z.string(),
});

export const AgendaSchema = z.object({
  from: z.string(),
  to: z.string(),
  assessments: z.array(AssessmentSchema),
  homework: z.array(HomeworkSchema),
});

export type PlanAssessment = z.infer<typeof PlanAssessmentSchema>;
export type AssessmentCheck = z.infer<typeof AssessmentCheckSchema>;
export type Assessment = z.infer<typeof AssessmentSchema>;
export type Homework = z.infer<typeof HomeworkSchema>;
export type Agenda = z.infer<typeof AgendaSchema>;
