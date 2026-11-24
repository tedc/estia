import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const CLASS_EVENT_KINDS = [
  'class_assembly',
  'strike',
  'field_trip',
  'evacuation_drill',
  'communication_read',
  'other',
  /** The whole class is away on a work placement (stage, PCTO): its teachers are free. */
  'work_placement',
  /** The class enters later, in these hours: decided that morning to cover an absence (SUB-6). */
  'late_entry',
  /** The class leaves earlier, in these hours (SUB-6). */
  'early_exit',
] as const;

const SlotSchema = z.number().int().min(1).max(12);

/** An annotation of the class register; without hours it concerns the whole day. */
export const CreateClassEventSchema = z.object({
  classGroupId: idOf('classGroup'),
  date: DateSchema,
  kind: z.enum(CLASS_EVENT_KINDS),
  fromSlot: SlotSchema.optional(),
  toSlot: SlotSchema.optional(),
  /** Required for `other`. */
  note: z.string().trim().min(1).max(2000).optional(),
  /** Required for `communication_read`, and only there. */
  communicationId: idOf('communication').optional(),
});

export const ClassEventSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  date: z.string(),
  kind: z.enum(CLASS_EVENT_KINDS),
  fromSlot: z.number().nullable(),
  toSlot: z.number().nullable(),
  note: z.string().nullable(),
  communicationId: z.string().nullable(),
  communicationTitle: z.string().nullable(),
  authorId: z.string(),
  cancellation: CancellationSchema,
});

export type CreateClassEvent = z.infer<typeof CreateClassEventSchema>;
export type ClassEvent = z.infer<typeof ClassEventSchema>;

// Kept in sync with packages/domain/src/exit-clearance.ts (a test in apps/api checks it).
/** Why a student may leave with the class, or stays (SUB-10). Values are added, never renamed. */
export const EXIT_CLEARANCE_REASONS = [
  'adult',
  'family_visto',
  'family_visto_on_paper',
  'family_request',
  'not_required',
  'no_visto',
] as const;
/** Where a student already is when the class leaves early (SUB-10). Values are added, never renamed. */
export const EXIT_AWAY = ['absent', 'left'] as const;
/** What the register does with the exit of a minor without the visto: refuse it, or warn. */
export const EXIT_WITHOUT_VISTO = ['refuse', 'warn'] as const;

/**
 * Who may leave when the class leaves early (SUB-10), student by student: `may_leave` or
 * `must_stay` (new values may be added), why (`EXIT_CLEARANCE_REASONS`), and how the visto was
 * taken: in the register by a guardian at a time, or on the diary recorded by a teacher. Only the
 * clearance: never the receipts of other notices.
 */
export const ExitClearanceStudentSchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  status: z.string(),
  reason: z.string(),
  /**
   * Not at school when the class leaves (`EXIT_AWAY`): absent that day, or already gone with an
   * exit of their own; null = at school. Such a student neither stays nor leaves with the class.
   */
  away: z.string().nullable(),
  /** A visto in the register: the guardian and when. */
  guardianName: z.string().nullable(),
  vistoAt: z.string().nullable(),
  /** The standing «visto sul diario»: who recorded it and when. */
  paperVisto: z
    .object({ id: z.string(), recordedAt: z.string(), recordedBy: z.string() })
    .nullable(),
});

export const ExitClearanceSchema = z.object({
  /** The early exit of the class that day that holds (the earliest); null = none. */
  classEventId: z.string().nullable(),
  /** The last hour the class is in, and the time it leaves at (end of that hour), if known. */
  leavesAfterSlot: z.number().nullable(),
  leavesAt: z.string().nullable(),
  /**
   * The notice to the families still standing (the latest: a new exit withdraws the earlier
   * ones), whose receipts count; null when the school did not tell them through the register.
   */
  noticeId: z.string().nullable(),
  requireVisto: z.boolean(),
  vistoChannel: z.string(),
  students: z.array(ExitClearanceStudentSchema),
});

/** «Visto sul diario»: the teacher saw a guardian's visto of the exit on the student's diary. */
export const CreateClassExitPaperVistoSchema = z.object({ studentId: idOf('student') });

export type ExitClearanceStudent = z.infer<typeof ExitClearanceStudentSchema>;
export type ExitClearance = z.infer<typeof ExitClearanceSchema>;
export type CreateClassExitPaperVisto = z.infer<typeof CreateClassExitPaperVistoSchema>;
