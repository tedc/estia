import { z } from 'zod';
import { BODY_MEMBER_ROLES } from './bodies';
import { CancellationSchema, DateSchema, idOf } from './common';
import { ActChannelSchema } from './paper-or-register';
import { JUSTIFICATION_MOTIVES } from './register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const STUDENT_PLAN_KINDS = ['pei', 'pdp', 'pfi', 'pfp'] as const;
export const PLAN_APPROVAL_STAGES = ['initial', 'interim_review', 'final_review'] as const;
export const PLAN_SIGNATURE_KINDS = ['acknowledged', 'signed'] as const;
export const PLAN_SIGNATURE_ROLES = ['guardian', 'self'] as const;
export const ADULT_PLAN_SIGNERS = ['student', 'student_and_guardians'] as const;
export const PLAN_DEADLINE_STATUSES = ['done', 'done_late', 'pending', 'overdue'] as const;
export const PLAN_MEASURE_KINDS = ['compensatory', 'dispensatory'] as const;
export const PLAN_SIGNATURE_QUORUMS = ['any', 'all'] as const;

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
  /**
   * Who of the body was present at the meeting that approved it (its attendance), members
   * without an account included; empty without a meeting or before the attendance is recorded.
   */
  presentMembers: z.array(
    z.object({
      userId: z.string().nullable(),
      displayName: z.string(),
      role: z.enum(BODY_MEMBER_ROLES),
      /** What a member without an account is there as (specialist of the ASL, expert). */
      qualification: z.string().nullable(),
    }),
  ),
});

/**
 * Who in the family (or the student, for a PFI or once of age) took the version in the register,
 * how and when. Only standing signatures (a cancelled one is gone from here, kept in the database).
 */
export const PlanSignatureSchema = z.object({
  /** The signature (`student-plan-signatures/:id/cancel`, HYB-6). */
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  kind: z.enum(PLAN_SIGNATURE_KINDS),
  /** `guardian`, or `self` when the student signed their own plan. Clients tolerate new values. */
  role: z.enum(PLAN_SIGNATURE_ROLES),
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
 * (`key` = `student`, role `self`); `where` is `register` or `paper` (new values may be added),
 * null = not yet; `expected` false for one who signed and is no longer expected to.
 */
export const PlanSignerSchema = z.object({
  key: z.string(),
  /** `guardian` or `self` (`PLAN_SIGNATURE_ROLES`); clients tolerate roles they do not know. */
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
    /** `guardian`, or `self` for the student (PLAN_SIGNATURE_ROLES). */
    signerRole: z.enum(PLAN_SIGNATURE_ROLES),
    signerUserId: idOf('user').optional(),
    kind: z.enum(PLAN_SIGNATURE_KINDS).default('signed'),
    signedOn: DateSchema,
  })
  .refine((v) => (v.signerRole === 'guardian') === (v.signerUserId !== undefined), {
    message: 'A guardian is named by their user; the student by the role only.',
    path: ['signerUserId'],
  });

/**
 * Where the families sign PEI, PDP, PFI and PFP (HYB-6): in the `register` with their account, on
 * `paper` (recorded by the office), or `both`, the starting value; and when a version counts as
 * signed: one signer (`any`, the starting value) or every one (`all`). Who signs for a student of
 * age is the other choice, `PlanSignatureSettingsSchema` (PLAN-5).
 */
export const PlanSignatureChannelSettingsSchema = z.object({
  pei: ActChannelSchema,
  pdp: ActChannelSchema,
  pfi: ActChannelSchema,
  pfp: ActChannelSchema,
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

/**
 * Who hears of a plan deadline coming (PLAN-6). Kept in sync with packages/domain/src/student-plans.ts
 * (a test in apps/api checks it). Add at the end, never rename.
 */
export const PLAN_REMINDER_RECIPIENTS = [
  'inclusion_referent',
  'coordinator',
  'pfi_tutor',
  'principal',
] as const;

const MonthDaySchema = z
  .string()
  .regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/, 'expected MM-DD')
  .refine((v) => {
    const [m, d] = v.split('-').map(Number);
    return (d ?? 0) <= ([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][(m ?? 1) - 1] ?? 0);
  }, 'no such day in every year');

/** The school's deadlines as MM-DD; null restores the default of the domain. */
/**
 * The deadlines as MM-DD, null = the register's default; each one left out stays as it is (the
 * reminder block saves only its own fields).
 */
export const PlanDeadlinesSettingsSchema = z.object({
  peiInitial: MonthDaySchema.nullable().optional(),
  peiInterim: MonthDaySchema.nullable().optional(),
  peiFinal: MonthDaySchema.nullable().optional(),
  pdpInitial: MonthDaySchema.nullable().optional(),
  pfiInitial: MonthDaySchema.nullable().optional(),
  pfiFinal: MonthDaySchema.nullable().optional(),
  /**
   * Days before an open deadline when its reminder goes out (PLAN-6), 0–120; null = no reminders.
   * Left out, it stays as it is.
   */
  reminderDays: z.number().int().min(0).max(120).nullable().optional(),
  /** Who gets the reminder, in the school's order; left out, it stays as it is. */
  reminderTo: z
    .array(z.enum(PLAN_REMINDER_RECIPIENTS))
    .max(PLAN_REMINDER_RECIPIENTS.length)
    .refine((v) => new Set(v).size === v.length, 'duplicate recipient')
    .optional(),
});

/** The deadlines in use (MM-DD), the school's own or the defaults, and their reminder. */
export const PlanDeadlinesSchema = z.object({
  peiInitial: z.string(),
  peiInterim: z.string(),
  peiFinal: z.string(),
  pdpInitial: z.string(),
  pfiInitial: z.string(),
  pfiFinal: z.string(),
  /** Days before the deadline (14 at first); null = no reminders. */
  reminderDays: z.number().nullable(),
  /** The inclusion referent and the coordinator at first. */
  reminderTo: z.array(z.enum(PLAN_REMINDER_RECIPIENTS)),
});

/** Run on demand by the presidenza, or every day by the worker. */
export const SendPlanRemindersSchema = z.object({
  /** One school year; left out, every year running today. */
  schoolYearId: idOf('schoolYear').optional(),
});

/** What a run of the reminders did: deadlines recalled now, notifications queued. */
export const PlanRemindersResultSchema = z.object({
  deadlines: z.number(),
  queued: z.number(),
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
export type PlanSignatureChannelSettings = z.infer<typeof PlanSignatureChannelSettingsSchema>;
export type PlanSignatureStatus = z.infer<typeof PlanSignatureStatusSchema>;
export type PlanSigner = z.infer<typeof PlanSignerSchema>;
export type PlanSignature = z.infer<typeof PlanSignatureSchema>;
export type PlanPaperSignature = z.infer<typeof PlanPaperSignatureSchema>;
export type AppointPfiTutor = z.infer<typeof AppointPfiTutorSchema>;
export type PfiTutor = z.infer<typeof PfiTutorSchema>;
export type PlanDeadlinesSettings = z.infer<typeof PlanDeadlinesSettingsSchema>;
export type PlanDeadlines = z.infer<typeof PlanDeadlinesSchema>;
export type PlanDeadlineRow = z.infer<typeof PlanDeadlineRowSchema>;
export type SendPlanReminders = z.infer<typeof SendPlanRemindersSchema>;
export type PlanRemindersResult = z.infer<typeof PlanRemindersResultSchema>;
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

/**
 * The school recognises a student-athlete of high level for a school year (DM 279/2018): the
 * discipline, the level (one of the school's list), the school tutor (a teacher of the class) and
 * the external sport tutor, by name and club only: no access to the register.
 */
export const RecordStudentAthleteSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  discipline: z.string().trim().min(1).max(120),
  level: z.string().trim().min(1).max(200),
  federation: z.string().trim().max(160).nullable().default(null),
  schoolTutorId: idOf('user'),
  sportTutorName: z.string().trim().min(1).max(120),
  sportClub: z.string().trim().min(1).max(160),
});

export const StudentAthleteSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  discipline: z.string(),
  level: z.string(),
  federation: z.string().nullable(),
  schoolTutorId: z.string(),
  schoolTutorName: z.string(),
  sportTutorName: z.string(),
  sportClub: z.string(),
  recordedBy: z.string(),
  recordedAt: z.string(),
  cancellation: CancellationSchema,
});

/** Where the PFP of the year stands: none written, a draft, approved, signed by the family. */
export const PFP_STATUSES = ['none', 'draft', 'approved', 'signed'] as const;

/** A student-athlete of a school year with their class: the list of a tutor or of the office. */
export const StudentAthleteRowSchema = z.object({
  /** The recognition (`student-athletes/:id/cancel`). */
  athleteId: z.string(),
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string().nullable(),
  className: z.string().nullable(),
  discipline: z.string(),
  level: z.string(),
  schoolTutorId: z.string(),
  schoolTutorName: z.string(),
  sportTutorName: z.string(),
  sportClub: z.string(),
  /** Clients tolerate statuses they do not know. */
  pfpStatus: z.string(),
});

/**
 * The motives a justification form offers for the student today (PLAN-8): decided by the API
 * from the school's options and the recognition of the current school year.
 */
export const JustificationMotivesOfferedSchema = z.object({
  motives: z.array(z.enum(JUSTIFICATION_MOTIVES)),
});

export type RecordStudentAthlete = z.infer<typeof RecordStudentAthleteSchema>;
export type StudentAthlete = z.infer<typeof StudentAthleteSchema>;
export type StudentAthleteRow = z.infer<typeof StudentAthleteRowSchema>;
export type JustificationMotivesOffered = z.infer<typeof JustificationMotivesOfferedSchema>;
