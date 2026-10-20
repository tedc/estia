import { z } from 'zod';
import { idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STUDENT_PLAN_KINDS = ['pei', 'pdp'] as const;

export const PlanSectionsSchema = z.record(
  z.string().regex(/^[a-z_]{1,60}$/),
  z.object({ text: z.string().max(20000) }),
);

export const CreateStudentPlanSchema = z.object({
  kind: z.enum(STUDENT_PLAN_KINDS),
  schoolYearId: idOf('schoolYear'),
  sections: PlanSectionsSchema,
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
  /** What the person reading may do: guardians read only. */
  access: z.enum(['read', 'write']),
});

export const PlanTemplatesSchema = z.record(
  z.enum(STUDENT_PLAN_KINDS),
  z.array(z.object({ key: z.string(), title: z.string() })),
);

export type CreateStudentPlan = z.infer<typeof CreateStudentPlanSchema>;
export type StudentPlanVersion = z.infer<typeof StudentPlanVersionSchema>;
export type StudentPlan = z.infer<typeof StudentPlanSchema>;
export type PlanTemplates = z.infer<typeof PlanTemplatesSchema>;
