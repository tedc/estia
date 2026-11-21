import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { GRADE_KINDS } from './register';

/**
 * Judgements of everyday tests (ORD-8): «Distinto» instead of a mark, on the school's scale for
 * the level of the class (`dailyJudgementScale` of `GET /classes/:id/rules`). Never averaged.
 */
export const CreateGradeJudgementSchema = z.object({
  studentId: idOf('student'),
  subjectId: idOf('subject'),
  date: DateSchema,
  kind: z.enum(GRADE_KINDS),
  /** The judgement of the scale, in any case, or its key («1» the best). */
  judgement: z.string().trim().min(1).max(60),
  comment: z.string().trim().max(2000).optional(),
  /** Read only where the school lets the teacher choose (`familyDailyJudgements: chosen`). */
  visibleToFamily: z.boolean().default(true),
});

export const GradeJudgementSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  subjectId: z.string(),
  teacherId: z.string(),
  date: z.string(),
  kind: z.enum(GRADE_KINDS),
  judgement: z.string(),
  /** Place in the scale of that day, 1 the best. */
  rank: z.number().int(),
  scaleSize: z.number().int(),
  comment: z.string().nullable(),
  visibleToFamily: z.boolean(),
  cancellation: CancellationSchema,
});

/** A judgement of the scale with the key that gives it in the register. */
export const JudgementChoiceSchema = z.object({ judgement: z.string(), key: z.string() });

/** How a student's judgements go: the last one and its direction, never a mean. */
export const JudgementTrendSchema = z.object({
  count: z.number().int(),
  /** The last judgement; null without judgements. */
  latest: z.string().nullable(),
  /** `better`, `worse`, `steady` against the one before; null with fewer than two. */
  direction: z.string().nullable(),
  /** How many of each judgement, in the scale's order. */
  counts: z.array(z.number().int()),
  /** Always null: there is no mean of judgements. */
  average: z.null(),
});

export const ClassJudgementsQuerySchema = z.object({ subjectId: idOf('subject').optional() });

/** The judgements of a class (one subject or all), with the scale and each student's trend. */
export const ClassJudgementsSchema = z.object({
  classGroupId: z.string(),
  /** `judgements`, `tenths` or `none` (EVALUATION_FORMS): how everyday tests are evaluated. */
  dailyEvaluation: z.string(),
  scale: z.array(JudgementChoiceSchema),
  /** What the family sees between periods: `all`, `chosen`, `none`. */
  familyDailyJudgements: z.string(),
  judgements: z.array(GradeJudgementSchema),
  students: z.array(z.object({ studentId: z.string(), trend: JudgementTrendSchema })),
});

/** One student's judgements by subject: what the family sees, or everything for the staff. */
export const StudentJudgementsSchema = z.object({
  studentId: z.string(),
  dailyEvaluation: z.string(),
  scale: z.array(JudgementChoiceSchema),
  familyDailyJudgements: z.string(),
  subjects: z.array(
    z.object({
      subjectId: z.string(),
      subjectName: z.string(),
      judgements: z.array(GradeJudgementSchema),
      trend: JudgementTrendSchema,
    }),
  ),
});

export type CreateGradeJudgement = z.infer<typeof CreateGradeJudgementSchema>;
export type GradeJudgement = z.infer<typeof GradeJudgementSchema>;
export type JudgementTrendView = z.infer<typeof JudgementTrendSchema>;
export type ClassJudgementsQuery = z.infer<typeof ClassJudgementsQuerySchema>;
export type ClassJudgements = z.infer<typeof ClassJudgementsSchema>;
export type StudentJudgements = z.infer<typeof StudentJudgementsSchema>;
