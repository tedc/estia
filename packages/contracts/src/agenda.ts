import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ASSESSMENT_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;
/** From when the paper of an assessment may be shown to the class (PRV-1). */
export const ASSESSMENT_PAPER_RELEASES = ['day_after', 'assessment_day', 'never'] as const;

export const PlanAssessmentSchema = z.object({
  classGroupId: idOf('classGroup'),
  subjectId: idOf('subject'),
  date: DateSchema,
  kind: z.enum(ASSESSMENT_KINDS),
  description: z.string().trim().max(2000).default(''),
  /**
   * The study group it is for (a language, an articulation): it counts in the limits only for
   * the group's students. Absent: the whole class.
   */
  studyGroupId: idOf('studyGroup').optional(),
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
  limits: z.object({
    maxPerDay: z.number(),
    maxPerWeek: z.number().nullable(),
    /** The kinds the school counts in the limits; one of another kind is always allowed. */
    countedKinds: z.array(z.enum(ASSESSMENT_KINDS)),
  }),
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
  /** `null`: for the whole class. */
  studyGroupId: z.string().nullable(),
  /**
   * When its teacher showed the class the paper (attachments of kind `assessment`, PRV-1); until
   * then only the teacher and the presidenza see the files. `null`: not released.
   */
  papersReleasedAt: z.string().nullable(),
  /** The first day the teacher may release the paper, as the school chooses; `null`: never. */
  papersReleasableFrom: z.string().nullable(),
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

/** Homework with a due date (`homework_assignments`), listed when it is due. */
export const HomeworkAssignmentSchema = z.object({
  id: z.string(),
  lessonId: z.string(),
  classGroupId: z.string(),
  subjectId: z.string(),
  assignedOn: z.string(),
  dueOn: z.string(),
  text: z.string(),
  assignedBy: z.string(),
});

export const AgendaSchema = z.object({
  from: z.string(),
  to: z.string(),
  assessments: z.array(AssessmentSchema),
  /** Free-text homework of the lessons in the range, by the day it was assigned. */
  homework: z.array(HomeworkSchema),
  /** Homework due in the range, by due date. */
  assignments: z.array(HomeworkAssignmentSchema),
});

export type PlanAssessment = z.infer<typeof PlanAssessmentSchema>;
export type AssessmentCheck = z.infer<typeof AssessmentCheckSchema>;
export type Assessment = z.infer<typeof AssessmentSchema>;
export type Homework = z.infer<typeof HomeworkSchema>;
export type HomeworkAssignment = z.infer<typeof HomeworkAssignmentSchema>;
export type Agenda = z.infer<typeof AgendaSchema>;
