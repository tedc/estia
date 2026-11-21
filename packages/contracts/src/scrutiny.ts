import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { MyReportCardReceiptSchema } from './meeting-report-cards';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const RECOVERY_OPT_OUT_DECLARERS = ['guardian', 'student', 'office'] as const;
export const FINAL_OUTCOMES = [
  'admitted',
  'not_admitted',
  'suspended_judgement',
  'year_not_valid',
] as const;
export const DEFERRED_OUTCOMES = ['admitted', 'not_admitted'] as const;

/**
 * The scale of the grades of a scrutinio (proposals and behaviour): whole numbers in it. The
 * board carries it (`Scrutiny.gradeScale`), so a client checks a value before sending it.
 */
export const FINAL_GRADE_SCALE = { min: 1, max: 10 } as const;

const FinalGradeSchema = z.number().int().min(FINAL_GRADE_SCALE.min).max(FINAL_GRADE_SCALE.max);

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

// Kept in sync with packages/domain/src/scrutiny.ts (a test in apps/api checks it).
export const RELIGION_JUDGEMENT_KINDS = ['catholic_religion', 'alternative_activity'] as const;

/**
 * The judgement of Catholic religion or of the alternative activity (SCR-2): a voice of the
 * school's scale (`GET /school/religion-judgement-settings`), never a number.
 */
export const SetReligionJudgementSchema = z.object({
  studentId: idOf('student'),
  judgement: z.string().trim().min(1).max(40),
});
export type SetReligionJudgement = z.infer<typeof SetReligionJudgementSchema>;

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
  /** The whole grades the API accepts for proposals and behaviour. Older servers leave it out. */
  gradeScale: z.object({ min: z.number(), max: z.number() }).optional(),
  subjects: z.array(z.object({ id: z.string(), name: z.string() })),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      behaviourGrade: z.number().nullable(),
      finalAverage: z.number().nullable(),
      credit: z.number().nullable(),
      /** Final scrutinio: the council's decision, `null` until decided. */
      outcome: z.enum(FINAL_OUTCOMES).nullable(),
      outcomeMotivation: z.string().nullable(),
      /**
       * Religion or the alternative activity: a judgement, outside the grades and the average;
       * `null` for who attends neither. Older servers leave it out.
       */
      religion: z
        .object({
          kind: z.enum(RELIGION_JUDGEMENT_KINDS),
          judgement: z.string().nullable(),
        })
        .nullable()
        .optional(),
      grades: z.array(
        z.object({
          subjectId: z.string(),
          /** Weighted average of the period, at the opening or at the last recalculation. */
          average: z.number().nullable(),
          proposedGrade: z.number().nullable(),
          /** The teacher who confirmed or changed the proposal; `null` = the computed one. */
          updatedBy: z.string().nullable(),
          updatedAt: z.string().nullable(),
          /** When the chair last recalculated the proposals (SCR-1); `null` = since the opening. */
          recomputedAt: z.string().nullable(),
        }),
      ),
    }),
  ),
});

/** What a recalculation of the proposals changed (SCR-1). */
export const RecomputeScrutinyResultSchema = z.object({
  id: z.string(),
  /** Proposals whose average or grade changed. */
  changed: z.number().int(),
  /** Proposals changed by hand that kept the teacher's grade (only the average moved). */
  keptByHand: z.number().int(),
});
export type RecomputeScrutinyResult = z.infer<typeof RecomputeScrutinyResultSchema>;

export const SetCoordinatorSchema = z.object({ teacherId: idOf('user') });

export const SetOutcomeSchema = z.object({
  studentId: idOf('student'),
  outcome: z.enum(FINAL_OUTCOMES),
  /** Required to refuse the admission, and to admit to the exam with an insufficiency. */
  motivation: z.string().trim().min(3).max(4000).optional(),
  /** The debts (carenze) of a suspended judgement: every insufficient subject. */
  debts: z
    .array(z.object({ subjectId: idOf('subject'), note: z.string().trim().max(2000).optional() }))
    .max(20)
    .default([]),
});

export const ScrutinyDebtSchema = z.object({
  id: z.string(),
  scrutinyId: z.string(),
  studentId: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  grade: z.number(),
  note: z.string().nullable(),
  recovery: z
    .object({ id: z.string(), heldOn: z.string(), grade: z.number(), note: z.string().nullable() })
    .nullable(),
  /** The family declared it will not use the school's recovery course (REC-2). */
  optedOut: z.boolean(),
  optOut: z
    .object({
      id: z.string(),
      declaredOn: z.string(),
      declaredBy: z.string(),
      declarer: z.enum(RECOVERY_OPT_OUT_DECLARERS),
    })
    .nullable(),
});

/**
 * The declaration of not using the recovery course of a debt (O.M. 92/2007, art. 7): by a
 * guardian, the student of age, or the office for one delivered on paper. Today when not given.
 */
export const DeclareRecoveryOptOutSchema = z.object({
  declaredOn: DateSchema.optional(),
});

/** Tabellone: the class at a glance, for the council. */
export const ScrutinyBoardSchema = z.object({
  scrutinyId: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  periodName: z.string(),
  isFinal: z.boolean(),
  closedAt: z.string().nullable(),
  /** When the tabellone went to the families (SCR-3); `null` = not published. */
  publishedAt: z.string().nullable(),
  subjects: z.array(z.object({ id: z.string(), name: z.string() })),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      grades: z.array(z.object({ subjectId: z.string(), grade: z.number().nullable() })),
      behaviourGrade: z.number().nullable(),
      finalAverage: z.number().nullable(),
      credit: z.number().nullable(),
      validity: z.enum(['ok', 'at_risk', 'over_limit', 'unknown']),
      /** What the grades point to; the council decides. `null` until grades and behaviour exist. */
      proposedOutcome: z.enum(FINAL_OUTCOMES).nullable(),
      outcome: z.enum(FINAL_OUTCOMES).nullable(),
      debtSubjectIds: z.array(z.string()),
      deferredOutcome: z.enum(DEFERRED_OUTCOMES).nullable(),
    }),
  ),
});

/** The data of the report card (documento di valutazione), ready to print. */
/** The report cards of a student: one per closed scrutinio, newest first. */
export const StudentReportCardsSchema = z.array(
  z.object({
    scrutinyId: z.string(),
    schoolYear: z.string(),
    className: z.string(),
    periodName: z.string(),
    isFinal: z.boolean(),
    closedAt: z.string(),
    /** The receipt of the pagella by the family (HYB-10). */
    receipt: MyReportCardReceiptSchema,
  }),
);
export type StudentReportCards = z.infer<typeof StudentReportCardsSchema>;

export const ReportCardSchema = z.object({
  school: z.object({ name: z.string(), ministryCode: z.string() }),
  schoolYear: z.string(),
  className: z.string(),
  period: z.object({ name: z.string(), isFinal: z.boolean() }),
  student: z.object({
    studentId: z.string(),
    givenName: z.string(),
    familyName: z.string(),
    birthDate: z.string(),
  }),
  subjects: z.array(
    z.object({
      subjectId: z.string(),
      name: z.string(),
      grade: z.number(),
      /**
       * Minutes of absence in the lessons of the subject in the period (REG-9); null when the
       * school chose not to show them in the pagella. Absent in answers before 8/11.
       */
      absentMinutes: z.number().nullable().optional(),
    }),
  ),
  behaviourGrade: z.number(),
  absentMinutes: z.number(),
  finalAverage: z.number().nullable(),
  credit: z.number().nullable(),
  outcome: z.enum(FINAL_OUTCOMES).nullable(),
  debts: z.array(
    z.object({
      subjectName: z.string(),
      grade: z.number(),
      note: z.string().nullable(),
      recoveryGrade: z.number().nullable(),
    }),
  ),
  deferred: z
    .object({
      outcome: z.enum(DEFERRED_OUTCOMES),
      decidedOn: z.string(),
      credit: z.number().nullable(),
    })
    .nullable(),
  closedAt: z.string(),
});

export const CreateMinutesSchema = z.object({
  /** Omitted: a first draft from the data of the scrutinio. */
  body: z.string().trim().min(10).max(100_000).optional(),
});

export const MinutesVersionSchema = z.object({
  id: z.string(),
  version: z.number(),
  body: z.string(),
  createdBy: z.string(),
  createdAt: z.string(),
  approvedAt: z.string().nullable(),
  approvedBy: z.string().nullable(),
});

export const RecordRecoveryResultSchema = z.object({
  debtId: idOf('scrutinyDebt'),
  heldOn: DateSchema,
  grade: z.number().int().min(1).max(10),
  note: z.string().trim().max(2000).optional(),
});

/**
 * The elaborato critico di cittadinanza attiva of a student suspended with 6 in behaviour
 * (L. 150/2024): its topic and the council's evaluation, after the scrutinio.
 */
export const RecordCitizenshipEssaySchema = z.object({
  studentId: idOf('student'),
  topic: z.string().trim().min(3).max(1000),
  heldOn: DateSchema,
  grade: z.number().int().min(1).max(10),
  note: z.string().trim().min(1).max(2000).optional(),
});

export const CompleteOutcomeSchema = z.object({
  studentId: idOf('student'),
  outcome: z.enum(DEFERRED_OUTCOMES),
  motivation: z.string().trim().min(3).max(4000).optional(),
  decidedOn: DateSchema,
  /** The council assigns the upper end of the credit band. */
  upperBand: z.boolean().default(false),
});

export type SetCoordinator = z.infer<typeof SetCoordinatorSchema>;
export type SetOutcome = z.infer<typeof SetOutcomeSchema>;
export type ScrutinyDebt = z.infer<typeof ScrutinyDebtSchema>;
export type ScrutinyBoard = z.infer<typeof ScrutinyBoardSchema>;
export type ReportCard = z.infer<typeof ReportCardSchema>;
export type CreateMinutes = z.infer<typeof CreateMinutesSchema>;
export type MinutesVersion = z.infer<typeof MinutesVersionSchema>;
export type RecordRecoveryResult = z.infer<typeof RecordRecoveryResultSchema>;
export type DeclareRecoveryOptOut = z.infer<typeof DeclareRecoveryOptOutSchema>;
export type RecordCitizenshipEssay = z.infer<typeof RecordCitizenshipEssaySchema>;
export type CompleteOutcome = z.infer<typeof CompleteOutcomeSchema>;
export type OpenScrutiny = z.infer<typeof OpenScrutinySchema>;
export type SetScrutinyGrade = z.infer<typeof SetScrutinyGradeSchema>;
export type SetBehaviour = z.infer<typeof SetBehaviourSchema>;
export type CloseScrutiny = z.infer<typeof CloseScrutinySchema>;
export type ScrutinySummary = z.infer<typeof ScrutinySummarySchema>;
export type Scrutiny = z.infer<typeof ScrutinySchema>;

// Kept in sync with packages/domain/src/published-outcomes.ts (a test in apps/api checks it).
export const SUSPENSION_READINGS = ['shown', 'pending'] as const;
export const PUBLISHED_OUTCOMES = [
  'admitted',
  'not_admitted',
  'suspended_judgement',
  'pending',
] as const;

/**
 * The tabellone published to the families of the class (SCR-3, Garante privacy): only the name
 * and «ammesso / non ammesso» (or how the school reads a suspended judgement), never grades,
 * average, credit or the subjects to recover. `GET /classes/:id/published-outcomes`.
 */
export const PublishedOutcomesSchema = z.object({
  scrutinyId: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  schoolYear: z.string(),
  periodName: z.string(),
  publishedAt: z.string(),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      outcome: z.enum(PUBLISHED_OUTCOMES),
    }),
  ),
});
export type PublishedOutcomes = z.infer<typeof PublishedOutcomesSchema>;
