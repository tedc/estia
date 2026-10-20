import { z } from 'zod';
import { idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STUDENT_PLAN_KINDS = ['pei', 'pdp'] as const;
export const PLAN_MEASURE_KINDS = ['compensatory', 'dispensatory'] as const;

/** A compensatory tool or dispensatory measure, for one subject or (null) for all. */
export const PlanMeasureSchema = z.object({
  kind: z.enum(PLAN_MEASURE_KINDS),
  text: z.string().trim().min(1).max(500),
  subjectId: idOf('subject').nullable().default(null),
});

export const PlanSectionsSchema = z.record(
  z.string().regex(/^[a-z_]{1,60}$/),
  z.object({ text: z.string().max(20000) }),
);

export const CreateStudentPlanSchema = z.object({
  kind: z.enum(STUDENT_PLAN_KINDS),
  schoolYearId: idOf('schoolYear'),
  sections: PlanSectionsSchema,
  /** The structured list the class teachers see during lessons and assessments. */
  measures: z.array(PlanMeasureSchema).max(60).default([]),
});

export const StudentPlanVersionSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(STUDENT_PLAN_KINDS),
  version: z.number(),
  authorId: z.string(),
  authorName: z.string(),
  createdAt: z.string(),
});

export const StudentPlanSchema = StudentPlanVersionSchema.extend({
  sections: PlanSectionsSchema,
  measures: z.array(
    z.object({
      kind: z.enum(PLAN_MEASURE_KINDS),
      text: z.string(),
      subjectId: z.string().nullable(),
    }),
  ),
  /** What the person reading may do: guardians read only. */
  access: z.enum(['read', 'write']),
});

export const PlanTemplatesSchema = z.record(
  z.enum(STUDENT_PLAN_KINDS),
  z.array(z.object({ key: z.string(), title: z.string() })),
);

/** The measures in force for a student (latest PEI/PDP version), for the class teachers. */
export const PlanMeasuresSchema = z.object({
  studentId: z.string(),
  plans: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(STUDENT_PLAN_KINDS),
      version: z.number(),
      schoolYearId: z.string(),
    }),
  ),
  measures: z.array(
    z.object({
      kind: z.enum(PLAN_MEASURE_KINDS),
      text: z.string(),
      subjectId: z.string().nullable(),
      planKind: z.enum(STUDENT_PLAN_KINDS),
    }),
  ),
});

export type PlanMeasures = z.infer<typeof PlanMeasuresSchema>;
export type CreateStudentPlan = z.infer<typeof CreateStudentPlanSchema>;
export type StudentPlanVersion = z.infer<typeof StudentPlanVersionSchema>;
export type StudentPlan = z.infer<typeof StudentPlanSchema>;
export type PlanTemplates = z.infer<typeof PlanTemplatesSchema>;
