import { z } from 'zod';
import { idOf } from './common';

const FinalGradeSchema = z.number().int().min(1).max(10);

export const OpenScrutinySchema = z.object({
  periodId: idOf('period'),
  classGroupId: idOf('classGroup'),
});

export const SetScrutinyGradeSchema = z.object({
  studentId: idOf('student'),
  subjectId: idOf('subject'),
  grade: FinalGradeSchema,
});

export const SetBehaviourSchema = z.object({
  studentId: idOf('student'),
  grade: FinalGradeSchema,
});

export const CloseScrutinySchema = z.object({
  /** Students to whom the council assigns the upper end of the credit band. */
  upperBandStudentIds: z.array(idOf('student')).default([]),
});

export const ScrutinySummarySchema = z.object({
  id: z.string(),
  periodId: z.string(),
  classGroupId: z.string(),
  isFinal: z.boolean(),
  closedAt: z.string().nullable(),
});

export const ScrutinySchema = ScrutinySummarySchema.extend({
  closedBy: z.string().nullable(),
  subjects: z.array(z.object({ id: z.string(), name: z.string() })),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      behaviourGrade: z.number().nullable(),
      finalAverage: z.number().nullable(),
      credit: z.number().nullable(),
      grades: z.array(
        z.object({
          subjectId: z.string(),
          /** Weighted average of the period, computed when the scrutinio was opened. */
          average: z.number().nullable(),
          proposedGrade: z.number().nullable(),
          updatedBy: z.string().nullable(),
          updatedAt: z.string().nullable(),
        }),
      ),
    }),
  ),
});

export type OpenScrutiny = z.infer<typeof OpenScrutinySchema>;
export type SetScrutinyGrade = z.infer<typeof SetScrutinyGradeSchema>;
export type SetBehaviour = z.infer<typeof SetBehaviourSchema>;
export type CloseScrutiny = z.infer<typeof CloseScrutinySchema>;
export type ScrutinySummary = z.infer<typeof ScrutinySummarySchema>;
export type Scrutiny = z.infer<typeof ScrutinySchema>;
