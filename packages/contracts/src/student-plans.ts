import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { ActChannelSchema } from './paper-or-register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STUDENT_PLAN_KINDS = ['pei', 'pdp', 'pfi'] as const;
export const PLAN_APPROVAL_STAGES = ['initial', 'interim_review', 'final_review'] as const;
export const PLAN_SIGNATURE_KINDS = ['acknowledged', 'signed'] as const;
export const PLAN_DEADLINE_STATUSES = ['done', 'done_late', 'pending', 'overdue'] as const;
export const PLAN_MEASURE_KINDS = ['compensatory', 'dispensatory'] as const;
export const PLAN_SIGNATURE_QUORUMS = ['any', 'all'] as const;
export const PLAN_SIGNER_ROLES = ['guardian', 'student'] as const;

/** Codes of the common measures proposed when writing (repeated from the domain, add-only). */
export const COMMON_PLAN_MEASURE_CODES = [
  'calculator',
  'formula_tables',
  'text_to_speech',
  'word_processor',
  'concept_maps',
  'digital_dictionary',
  'no_reading_aloud',
  'no_dictation',
  'extra_time',
  'fewer_items',
  'scheduled_orals',
  'content_over_form',
  'oral_foreign_language',
] as const;

export const CommonPlanMeasureSchema = z.object({
  /** Stable code; clients tolerate codes they do not know. */
  code: z.string(),
  kind: z.enum(PLAN_MEASURE_KINDS),
  text: z.string(),
});
export type CommonPlanMeasure = z.infer<typeof CommonPlanMeasureSchema>;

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

/** The approval of a version (GLO for a PEI, class council for a PDP or a PFI), if any. */
export const PlanApprovalSchema = z.object({
  id: z.string(),
  stage: z.enum(PLAN_APPROVAL_STAGES),
  decidedOn: z.string(),
  meetingId: z.string().nullable(),
  approvedBy: z.string(),
  approvedByName: z.string(),
  recordedAt: z.string(),
});

/**
 * Who in the family (or the student, for a PFI) took the version in the register, how and when.
 * Only standing signatures (a cancelled one is gone from here, kept in the database).
 */
export const PlanSignatureSchema = z.object({
  /** The signature (`student-plan-signatures/:id/cancel`, HYB-6). */
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  kind: z.enum(PLAN_SIGNATURE_KINDS),
  signedAt: z.string(),
});

/** «Firmato su carta» (HYB-6): the signed sheet recorded by who keeps special-category data. */
export const PlanPaperSignatureSchema = z.object({
  id: z.string(),
  kind: z.enum(PLAN_SIGNATURE_KINDS),
  /** The date written on the sheet. */
  signedOn: z.string(),
  recordedAt: z.string(),
  recordedBy: z.string(),
  recordedByName: z.string(),
});

/**
 * One signer of an approved version (HYB-6): a guardian (`key` = their user id) or the student
 * (`key` = `student`); `where` is `register` or `paper` (new values may be added), null = not
 * yet; `expected` false for one who signed and is no longer a guardian.
 */
export const PlanSignerSchema = z.object({
  key: z.string(),
  /** `guardian` or `student`; clients tolerate roles they do not know. */
  role: z.string(),
  displayName: z.string().nullable(),
  expected: z.boolean(),
  where: z.string().nullable(),
  at: z.string().nullable(),
  askInRegister: z.boolean(),
  signOnPaper: z.boolean(),
  /** The standing signature in the register, if any. */
  registerSignatureId: z.string().nullable(),
  paper: PlanPaperSignatureSchema.nullable(),
});

/** Where the signatures of a version stand, under the school's choice for its kind (HYB-6). */
export const PlanSignatureStatusSchema = z.object({
  channel: ActChannelSchema,
  /** Whether the version counts as «firmato» under the school's quorum. */
  signed: z.boolean(),
  expectedCount: z.number(),
  signedCount: z.number(),
  signers: z.array(PlanSignerSchema),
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
  /** Not annulled; null for a draft. */
  approval: PlanApprovalSchema.nullable(),
  signatures: z.array(PlanSignatureSchema),
  /** Signer by signer, in the register or on paper; null for a version not approved (HYB-6). */
  signatureStatus: PlanSignatureStatusSchema.nullable(),
  /** The version in force of its kind: the latest approved (the latest one if none is). */
  inForce: z.boolean(),
});

export const ApproveStudentPlanSchema = z.object({
  stage: z.enum(PLAN_APPROVAL_STAGES),
  decidedOn: DateSchema,
  /** The meeting of the GLO (PEI) or of the class council (PDP, PFI) that approved it. */
  meetingId: idOf('bodyMeeting').optional(),
});

export const SignStudentPlanSchema = z.object({ kind: z.enum(PLAN_SIGNATURE_KINDS) });

/**
 * «Firmato su carta» (HYB-6): a guardian (their user id) or the student signed the printed
 * version on `signedOn`, the date of the sheet. The scan is an optional attachment of the plan.
 */
export const RecordPlanPaperSignatureSchema = z
  .object({
    signerRole: z.enum(PLAN_SIGNER_ROLES),
    signerUserId: idOf('user').optional(),
    kind: z.enum(PLAN_SIGNATURE_KINDS).default('signed'),
    signedOn: DateSchema,
  })
  .refine((v) => (v.signerRole === 'guardian') === (v.signerUserId !== undefined), {
    message: 'A guardian is named by their user; the student by the role only.',
    path: ['signerUserId'],
  });

/**
 * Where the families sign PEI, PDP and PFI (HYB-6): in the `register` with their account, on
 * `paper` (recorded by the office), or `both`, the starting value; and when a version counts as
 * signed: one signer (`any`, the starting value) or every one (`all`).
 */
export const PlanSignatureSettingsSchema = z.object({
  pei: ActChannelSchema,
  pdp: ActChannelSchema,
  pfi: ActChannelSchema,
  quorum: z.enum(PLAN_SIGNATURE_QUORUMS),
});

export const AppointPfiTutorSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  teacherId: idOf('user'),
});

export const PfiTutorSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  teacherId: z.string(),
  teacherName: z.string(),
  appointedBy: z.string(),
  appointedAt: z.string(),
  cancellation: CancellationSchema,
});

/** A student with a PFI tutor for the year, with their class: the list of a tutor or the office. */
export const PfiTuteeSchema = z.object({
  /** The appointment (`pfi-tutors/:id/cancel`). */
  tutorId: z.string(),
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string().nullable(),
  className: z.string().nullable(),
  teacherId: z.string(),
  teacherName: z.string(),
});

const MonthDaySchema = z
  .string()
  .regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/, 'expected MM-DD')
  .refine((v) => {
    const [m, d] = v.split('-').map(Number);
    return (d ?? 0) <= ([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(m ?? 1) - 1] ?? 0);
  }, 'no such day in every year');

/** The school's deadlines as MM-DD; null restores the default of the domain. */
export const PlanDeadlinesSettingsSchema = z.object({
  peiInitial: MonthDaySchema.nullable(),
  peiInterim: MonthDaySchema.nullable(),
  peiFinal: MonthDaySchema.nullable(),
  pdpInitial: MonthDaySchema.nullable(),
  pfiInitial: MonthDaySchema.nullable(),
  pfiFinal: MonthDaySchema.nullable(),
});

/** The deadlines in use (MM-DD), the school's own or the defaults. */
export const PlanDeadlinesSchema = z.object({
  peiInitial: z.string(),
  peiInterim: z.string(),
  peiFinal: z.string(),
  pdpInitial: z.string(),
  pfiInitial: z.string(),
  pfiFinal: z.string(),
});

/** One deadline of one student's plan: existence and state, never the content. */
export const PlanDeadlineRowSchema = z.object({
  studentId: z.string(),
  studentName: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  kind: z.enum(STUDENT_PLAN_KINDS),
  stage: z.enum(PLAN_APPROVAL_STAGES),
  dueOn: z.string(),
  status: z.enum(PLAN_DEADLINE_STATUSES),
  /** Date of the approval that met it, if any. */
  doneOn: z.string().nullable(),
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
      /** False only when no version of this kind is approved yet (the latest one is used). */
      approved: z.boolean(),
      /** Whether the family signed it, under the school's rule (HYB-6); null when not approved. */
      signed: z.boolean().nullable().default(null),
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
export type ApproveStudentPlan = z.infer<typeof ApproveStudentPlanSchema>;
export type SignStudentPlan = z.infer<typeof SignStudentPlanSchema>;
export type RecordPlanPaperSignature = z.infer<typeof RecordPlanPaperSignatureSchema>;
export type PlanSignatureSettings = z.infer<typeof PlanSignatureSettingsSchema>;
export type PlanSignatureStatus = z.infer<typeof PlanSignatureStatusSchema>;
export type PlanSigner = z.infer<typeof PlanSignerSchema>;
export type PlanSignature = z.infer<typeof PlanSignatureSchema>;
export type PlanPaperSignature = z.infer<typeof PlanPaperSignatureSchema>;
export type AppointPfiTutor = z.infer<typeof AppointPfiTutorSchema>;
export type PfiTutor = z.infer<typeof PfiTutorSchema>;
export type PlanDeadlinesSettings = z.infer<typeof PlanDeadlinesSettingsSchema>;
export type PlanDeadlines = z.infer<typeof PlanDeadlinesSchema>;
export type PlanDeadlineRow = z.infer<typeof PlanDeadlineRowSchema>;
export type PlanApproval = z.infer<typeof PlanApprovalSchema>;

/** That a student needs a PEI or a PDP, before any version: the basis only, never the document. */
export const RecordPlanNeedSchema = z.object({
  kind: z.enum(['pei', 'pdp']),
  basis: z.enum(['l104_certification', 'dsa_diagnosis', 'other_special_needs']),
  recordedOn: DateSchema,
});
export const PlanNeedSchema = RecordPlanNeedSchema.extend({
  id: z.string(),
  studentId: z.string(),
  cancellation: CancellationSchema,
});
export type RecordPlanNeed = z.infer<typeof RecordPlanNeedSchema>;
export type PlanNeed = z.infer<typeof PlanNeedSchema>;
export type PfiTutee = z.infer<typeof PfiTuteeSchema>;
