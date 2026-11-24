import { z } from 'zod';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';
import { ACT_CHANNELS, PaperRecordSchema } from './paper-or-register';

export const GRADE_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;
export const ATTENDANCE_KINDS = ['absence', 'late_entry', 'early_exit', 'hourly_absence'] as const;
export const NOTE_KINDS = ['disciplinary', 'didactic'] as const;
// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
/** A plain substitution, or an anticipation: the class leaves an hour earlier (SUB-6). */
export const SUBSTITUTION_KINDS = ['cover', 'anticipation'] as const;
// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
/** How who anticipates signs the hour: their own subject, or as the substitute (SUB-8). */
export const ANTICIPATION_SIGNATURES = ['own_subject', 'substitute'] as const;
// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const SIGNATURE_ROLES = [
  'curricular',
  'lab_codocent',
  'support',
  'religion',
  'substitute',
] as const;

export const ATTENDANCE_AUTHORISATIONS = [
  'teacher',
  'admin',
  'guardian_request',
  'standing_permission',
] as const;
/** What a client may ask for; `standing_permission` comes with `standingPermissionId`. */
const REQUESTED_AUTHORISATIONS = ['teacher', 'admin', 'guardian_request'] as const;

/** Hours required across subjects: Educazione civica, orientation. */
export const LESSON_TAGS = ['civic_education', 'orientation'] as const;

/** Homework given with the lesson, due on a date (listed by due date in the agenda). */
export const NewAssignmentSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  dueOn: DateSchema,
});

export const CreateLessonSchema = z.object({
  classGroupId: idOf('classGroup'),
  studyGroupId: idOf('studyGroup').optional(),
  subjectId: idOf('subject'),
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
  durationMinutes: z.number().int().min(1).max(240).default(60),
  topic: z.string().trim().max(2000).default(''),
  /** Free text, kept for older clients; `assignments` carries a due date. */
  homework: z.string().trim().max(2000).optional(),
  assignments: z.array(NewAssignmentSchema).max(10).default([]),
  /** The lesson counts towards Educazione civica and/or orientation hours. */
  tags: z.array(z.enum(LESSON_TAGS)).max(2).default([]),
});
/** A new text for the topic of a lesson (REG-3); the previous one is kept in `topicHistory`. */
export const CorrectTopicSchema = z.object({ topic: z.string().trim().min(1).max(2000) });
export type CorrectTopic = z.infer<typeof CorrectTopicSchema>;

export const LessonSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  studyGroupId: z.string().nullable(),
  subjectId: z.string(),
  date: z.string(),
  slot: z.number(),
  durationMinutes: z.number(),
  topic: z.string(),
  /**
   * The texts the topic had before each correction (REG-3), oldest first: the text replaced, who
   * replaced it and when. Empty when the topic was never corrected.
   */
  topicHistory: z.array(
    z.object({ topic: z.string(), changedBy: z.string(), changedAt: z.string() }),
  ),
  /** The last day (YYYY-MM-DD) who signed the lesson may correct its topic: the school's window. */
  topicCorrectableUntil: z.string(),
  homework: z.string().nullable(),
  /** Teacher ids of the standing signatures; `signatures` adds the role of each. */
  signedBy: z.array(z.string()),
  tags: z.array(z.enum(LESSON_TAGS)),
  signatures: z.array(
    z.object({
      teacherId: z.string(),
      role: z.enum(SIGNATURE_ROLES),
      substitutionId: z.string().nullable(),
    }),
  ),
  assignments: z.array(
    z.object({
      id: z.string(),
      dueOn: z.string(),
      text: z.string(),
      cancellation: CancellationSchema,
    }),
  ),
  cancellation: CancellationSchema,
});

/** Supplenza: who covers which hour of an absent teacher's post, authorised by the presidenza. */
export const CreateSubstitutionSchema = z.object({
  teachingId: idOf('teaching'),
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
  substituteId: idOf('user'),
});
/**
 * Where a step of a substitution is taken: the register, the paper sheet, or both (SUB-7); the
 * channels every hybrid flow shares (HYB-1).
 */
export const SIGNATURE_CHANNELS = ACT_CHANNELS;

/**
 * Where a substitution stands under the school's choice (SUB-7), as the API computes it:
 * `seen` and `signed` say where (`register`, `paper`; new values may be added), null = not yet;
 * the `ask…` flags say what the register asks the substitute; `signOnSheet` whether the printed
 * sheet still wants the substitute's signature.
 */
export const SubstitutionProgressSchema = z.object({
  seen: z.string().nullable(),
  signed: z.string().nullable(),
  askAcknowledgement: z.boolean(),
  askLessonSignature: z.boolean(),
  signOnSheet: z.boolean(),
});
export type SubstitutionProgress = z.infer<typeof SubstitutionProgressSchema>;

/** «Firmato sul foglio»: who recorded it in the register and when (SUB-7), a paper record. */
export const PaperSignatureSchema = PaperRecordSchema;

export const SubstitutionSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  teachingId: z.string(),
  subjectId: z.string(),
  absentTeacherId: z.string(),
  date: z.string(),
  slot: z.number(),
  substituteId: z.string(),
  substituteName: z.string(),
  authorisedBy: z.string(),
  /** When the substitute acknowledged it (presa visione). */
  seenAt: z.string().nullable(),
  cancellation: CancellationSchema,
  /**
   * `anticipation`: the substitute does now their own lesson of `movedSlot`, the class's last hour,
   * and the class leaves before it (SUB-6). New values may be added.
   */
  kind: z.string(),
  movedSlot: z.number().nullable(),
  /** The standing «firmato sul foglio», if any (SUB-7). */
  paperSignature: PaperSignatureSchema.nullable(),
  /** When the substitute signed the hour in the class register (standing signature). */
  lessonSignedAt: z.string().nullable(),
  progress: SubstitutionProgressSchema,
});

/** The day's signature sheet, to attach its signed paper scanned (SUB-7); null = none yet. */
/**
 * The day's signature sheet (SUB-7): its id (null = none yet), and whether the school's choice
 * still asks for signatures on paper (`false` = the register only, a list for the front desk).
 */
export const SubstitutionSheetSchema = z.object({
  id: z.string().nullable(),
  date: z.string(),
  sheetSignatures: z.boolean(),
});
export type SubstitutionSheet = z.infer<typeof SubstitutionSheetSchema>;
export const OpenSubstitutionSheetSchema = z.object({ date: DateSchema });
export type OpenSubstitutionSheet = z.infer<typeof OpenSubstitutionSheetSchema>;

export const CreateGradeSchema = z.object({
  studentId: idOf('student'),
  subjectId: idOf('subject'),
  date: DateSchema,
  kind: z.enum(GRADE_KINDS),
  /** As the teacher writes it: "7", "6+", "6½", "5/6", "7-". */
  written: z.string().trim().min(1).max(10),
  weight: z.number().min(0).max(10).default(1),
  comment: z.string().trim().max(2000).optional(),
  visibleToFamily: z.boolean().default(true),
});
export const GradeSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  subjectId: z.string(),
  teacherId: z.string(),
  date: z.string(),
  kind: z.enum(GRADE_KINDS),
  written: z.string(),
  /**
   * The grade as said aloud, for screen readers: «7-» is «sette meno» (`spokenGrade` in
   * packages/domain). Older servers leave it out: a client then reads `written`.
   */
  spoken: z.string().optional(),
  value: z.number(),
  weight: z.number(),
  comment: z.string().nullable(),
  visibleToFamily: z.boolean(),
  cancellation: CancellationSchema,
});

export const CreateAttendanceEventSchema = z.object({
  studentId: idOf('student'),
  date: DateSchema,
  kind: z.enum(ATTENDANCE_KINDS),
  slot: z.number().int().min(1).max(12).optional(),
  /** Without `clockTime`, required for every kind but `absence`. With it, derived when possible. */
  minutes: z.number().int().min(1).max(600).optional(),
  /** Late entry or early exit: when it happened. Minutes and hour follow from the timetable. */
  clockTime: ClockSchema.optional(),
  /**
   * Who authorised a late entry or an early exit: the teacher recording it, the presidenza
   * (`by` defaults to the person recording, if of the presidenza) or a guardian (`by` required).
   */
  authorisation: z
    .object({ kind: z.enum(REQUESTED_AUTHORISATIONS), by: idOf('user').optional() })
    .optional(),
  /**
   * The event falls under a standing permission: kind and clock time come from it, the
   * presidenza that granted it is the authoriser, and no justification is needed.
   */
  standingPermissionId: idOf('standingPermission').optional(),
  /**
   * An early exit of a minor: the pickup delegation of the person who collected the student
   * (valid that day, of that student). The document number is never repeated in the event.
   */
  pickupDelegationId: idOf('pickupDelegation').optional(),
  /**
   * An early exit asked by the family (HYB-5): the request of that student and day. The
   * authorisation becomes `guardian_request` by who asked; a request still waiting is accepted by
   * who records the exit.
   */
  earlyExitRequestId: idOf('earlyExitRequest').optional(),
  /**
   * The client asks the API to refuse a late entry or an early exit without `clockTime` or
   * without `authorisation` (unless under a standing permission). Clients that leave it out keep
   * the old behaviour (docs/decisions.md, 2026-10-21).
   */
  strict: z.boolean().optional(),
});

/**
 * The attendance event recorded. `warning`, when present, is a stable code the client explains:
 * `exit_clearance_missing` = a minor left with the class without the family's visto, recorded
 * because the school chose to warn instead of refusing (SUB-10). New codes may be added.
 */
export const AttendanceCreatedSchema = z.object({
  id: z.string(),
  warning: z.string().optional(),
});
export type AttendanceCreated = z.infer<typeof AttendanceCreatedSchema>;
// Kept in sync with packages/domain/src/justifications.ts (a test in apps/api checks it).
/** Where a justification was given (HYB-4): new values may be added, clients tolerate them. */
export const JUSTIFICATION_CHANNELS = ['register', 'paper'] as const;
export const PAPER_JUSTIFICATION_DOCUMENTS = ['booklet', 'form'] as const;
export const PAPER_JUSTIFICATION_SIGNERS = ['guardian', 'student'] as const;

/**
 * A justification on paper (HYB-4) recorded by a teacher of the class or the office: on the
 * booklet or on the printed form, who signed it (a guardian of the student, or the student of
 * age) and the date written on it.
 */
export const PaperJustificationSchema = z.object({
  document: z.enum(PAPER_JUSTIFICATION_DOCUMENTS),
  signedBy: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('guardian'), guardianshipId: idOf('guardianship') }),
    z.object({ kind: z.literal('student') }),
  ]),
  signedOn: DateSchema,
});
export type PaperJustification = z.infer<typeof PaperJustificationSchema>;

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
/** A dedicated motive beside the text: a competition or a training of a student-athlete. */
export const JUSTIFICATION_MOTIVES = ['sport_competition', 'sport_training'] as const;

export const CreateJustificationSchema = z.object({
  attendanceEventId: idOf('absence'),
  reason: z.string().trim().min(3).max(1000),
  /** Left out: an ordinary justification. Clients tolerate motives they do not know. */
  motive: z.enum(JUSTIFICATION_MOTIVES).optional(),
  /**
   * Staff only: the paper the family signed (HYB-4). Left out by staff, the justification is still
   * a paper one, with the signer not known (clients written before HYB-4).
   */
  paper: PaperJustificationSchema.optional(),
});

/**
 * The standing justification of an event (HYB-4), without its reason (it may speak of health):
 * where it was given (`register`, `paper`, or a value added later), the paper and who signed it.
 */
export const JustificationSummarySchema = z.object({
  id: z.string(),
  channel: z.string(),
  /** On paper: `booklet` or `form`; null when not said or given in the register. */
  paperDocument: z.string().nullable(),
  /** On paper: `guardian` (with the guardianship) or `student`; null when not known. */
  signedBy: z.object({ kind: z.string(), guardianshipId: z.string().nullable() }).nullable(),
  signedOn: z.string().nullable(),
  /** Who wrote it in the register: the family, or the teacher who recorded the paper. */
  justifiedBy: z.string(),
  justifiedAt: z.string(),
  accepted: z.boolean(),
});
export type JustificationSummary = z.infer<typeof JustificationSummarySchema>;

export const AttendanceEventSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  date: z.string(),
  kind: z.enum(ATTENDANCE_KINDS),
  slot: z.number().nullable(),
  minutes: z.number().nullable(),
  clockTime: z.string().nullable(),
  authorisation: z.object({ kind: z.enum(ATTENDANCE_AUTHORISATIONS), by: z.string() }).nullable(),
  standingPermissionId: z.string().nullable(),
  /** The pickup delegation used for an early exit, if any. */
  pickupDelegationId: z.string().nullable().optional(),
  /** The request of the family the early exit was recorded under, if any (HYB-5). */
  earlyExitRequestId: z.string().nullable().optional(),
  /** False for events under a standing permission. */
  requiresJustification: z.boolean(),
  justified: z.boolean(),
  /** The standing justification, if any (HYB-4): to see where it came from and to cancel it. */
  justification: JustificationSummarySchema.nullable().optional(),
  cancellation: CancellationSchema,
});

export const AcceptJustificationSchema = z
  .object({
    countsAsDerogation: z.boolean().default(false),
    /** The deliberation of the teachers' board whose derogations cover it. */
    deliberationId: idOf('deliberation').optional(),
  })
  .refine((v) => !v.deliberationId || v.countsAsDerogation, {
    message: 'a deliberation is cited only for a derogation',
    path: ['deliberationId'],
  });

export const CreateNoteSchema = z
  .object({
    classGroupId: idOf('classGroup'),
    /** With a category it may be left out: the note takes the category's base kind. */
    kind: z.enum(NOTE_KINDS).optional(),
    /** One of the school's categories in use (`GET note-categories`). */
    categoryId: idOf('noteCategory').optional(),
    date: DateSchema,
    text: z.string().trim().min(3).max(4000),
    /** Empty: the note concerns the whole class. */
    studentIds: z.array(idOf('student')).default([]),
    /** Left out: what the category says, or visible without a category. */
    visibleToFamily: z.boolean().optional(),
  })
  .refine((v) => v.kind !== undefined || v.categoryId !== undefined, {
    message: 'a note needs a kind or a category',
    path: ['kind'],
  });
export const NoteSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  /** The stable kind; with a category, its base kind. */
  kind: z.enum(NOTE_KINDS),
  /** The school's category, when the note has one. */
  category: z.object({ id: z.string(), label: z.string() }).nullable(),
  /** What the school's category says, or the kind for a note without one. */
  countsAsDisciplinary: z.boolean(),
  date: z.string(),
  text: z.string(),
  authorId: z.string(),
  studentIds: z.array(z.string()),
  visibleToFamily: z.boolean(),
  cancellation: CancellationSchema,
});

export type CreateLesson = z.infer<typeof CreateLessonSchema>;
export type CreateSubstitution = z.infer<typeof CreateSubstitutionSchema>;
export type Substitution = z.infer<typeof SubstitutionSchema>;
export type Lesson = z.infer<typeof LessonSchema>;
export type CreateGrade = z.infer<typeof CreateGradeSchema>;
export type Grade = z.infer<typeof GradeSchema>;
export type CreateAttendanceEvent = z.infer<typeof CreateAttendanceEventSchema>;
export type AttendanceEvent = z.infer<typeof AttendanceEventSchema>;
export type CreateJustification = z.infer<typeof CreateJustificationSchema>;
export type AcceptJustification = z.infer<typeof AcceptJustificationSchema>;
export type CreateNote = z.infer<typeof CreateNoteSchema>;
export type Note = z.infer<typeof NoteSchema>;

/**
 * A category of note the school defines (merit, missing homework or materials, information
 * only, …): its notes keep the base kind, count as disciplinary if the school says so, and are
 * visible to families by default if the school says so.
 */
export const NoteCategorySchema = z.object({
  id: z.string(),
  label: z.string(),
  baseKind: z.enum(NOTE_KINDS),
  countsForRisk: z.boolean(),
  visibleToFamily: z.boolean(),
  /** 0 first. */
  position: z.number(),
  archived: z.boolean(),
});
export type NoteCategory = z.infer<typeof NoteCategorySchema>;
export const NoteCategoryListSchema = z.array(NoteCategorySchema);

export const CreateNoteCategorySchema = z.object({
  label: z.string().trim().min(1).max(60),
  baseKind: z.enum(NOTE_KINDS),
  countsForRisk: z.boolean(),
  visibleToFamily: z.boolean().default(true),
});
export type CreateNoteCategory = z.infer<typeof CreateNoteCategorySchema>;

/** The base kind stays: the notes already written keep the kind they were given. */
export const UpdateNoteCategorySchema = z.object({
  label: z.string().trim().min(1).max(60),
  countsForRisk: z.boolean(),
  visibleToFamily: z.boolean(),
});
export type UpdateNoteCategory = z.infer<typeof UpdateNoteCategorySchema>;

/** The categories still in use, first to last: every one of them, each once. */
export const OrderNoteCategoriesSchema = z.object({
  ids: z.array(idOf('noteCategory')).max(50),
});
export type OrderNoteCategories = z.infer<typeof OrderNoteCategoriesSchema>;
