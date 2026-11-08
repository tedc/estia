import { z } from 'zod';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';
import { ActChannelSchema, ActProgressSchema, PaperRecordSchema } from './paper-or-register';

/**
 * The class register on paper (HYB-11): where the teacher signs the hour (`register` only, as
 * before; `paper`, the day's sheet the office then records; `both`) and who saves the roll call at
 * the assembly point of an evacuation (`register`: the teacher from the phone; `paper`: the office
 * from the ticked sheet; `both`). Until the school chooses: `register` and `both`.
 */
export const PaperRegisterSettingsSchema = z.object({
  lessonSignature: ActChannelSchema,
  evacuationRollCall: ActChannelSchema,
});
export type PaperRegisterSettings = z.infer<typeof PaperRegisterSettingsSchema>;

// Kept in sync with packages/domain/src/paper-register.ts (a test in apps/api checks it).
/** Where a roll call was saved: by the teacher in the register, or from the ticked paper sheet. */
export const ROLL_CALL_SOURCES = ['register', 'paper'] as const;

/** One hour of the class's day: from the timetable, the register or a paper record. */
export const DaySheetHourSchema = z.object({
  slot: z.number(),
  subjectId: z.string(),
  teacherId: z.string(),
  /** The lesson written in the register for that hour and subject; null = none. */
  lessonId: z.string().nullable(),
  topic: z.string().nullable(),
  /** In the class's timetable that day (false: only in the register or on paper). */
  inTimetable: z.boolean(),
  /** When this teacher signed the hour in the register (standing); null = not signed there. */
  registerSignedAt: z.string().nullable(),
  /** The standing «firmata sul foglio» recorded by the office; null = none. */
  paperSignature: PaperRecordSchema.nullable(),
  progress: ActProgressSchema,
});
export type DaySheetHour = z.infer<typeof DaySheetHourSchema>;

/**
 * The class's sheet of the day (HYB-11): its hours with subject and teacher, whether each is
 * signed (in the register or on paper), the students for the roll call; `signatures` says whether
 * the printed sheet keeps the column for signatures (the school takes paper); `sheetId` the sheet
 * to attach its signed scan to, null = none yet.
 */
export const ClassDaySheetSchema = z.object({
  classGroupId: z.string(),
  date: z.string(),
  channel: ActChannelSchema,
  signatures: z.boolean(),
  sheetId: z.string().nullable(),
  hours: z.array(DaySheetHourSchema),
  students: z.array(
    z.object({ studentId: z.string(), givenName: z.string(), familyName: z.string() }),
  ),
});
export type ClassDaySheet = z.infer<typeof ClassDaySheetSchema>;

/** «Firmata sul foglio»: the office records that the teacher signed this hour on the sheet. */
export const CreateLessonPaperSignatureSchema = z.object({
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
  teacherId: idOf('user'),
  subjectId: idOf('subject'),
});
export type CreateLessonPaperSignature = z.infer<typeof CreateLessonPaperSignatureSchema>;

export const OpenClassDaySheetSchema = z.object({ date: DateSchema });
export type OpenClassDaySheet = z.infer<typeof OpenClassDaySheetSchema>;

/**
 * The roll call at the assembly point (HYB-11): the hour of the evacuation list (`slot`, `time` if
 * the list was for a clock time), when the roll call was made (`calledAt`), the students ticked
 * present; who was expected and is not ticked is missing. `source`: the teacher from the phone
 * (`register`) or the office from the ticked sheet (`paper`).
 */
export const CreateEvacuationRollCallSchema = z.object({
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
  time: ClockSchema.nullable().default(null),
  calledAt: ClockSchema,
  presentStudentIds: z.array(idOf('student')).max(100),
  source: z.enum(ROLL_CALL_SOURCES),
  note: z.string().trim().max(1000).nullable().default(null),
});
export type CreateEvacuationRollCall = z.input<typeof CreateEvacuationRollCallSchema>;

export const EvacuationRollCallSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  date: z.string(),
  slot: z.number(),
  time: z.string().nullable(),
  calledAt: z.string(),
  /** `register` or `paper`; new values may be added. */
  source: z.string(),
  /** The evacuation drill of the class that day it belongs to; null = none annotated. */
  classEventId: z.string().nullable(),
  expectedCount: z.number(),
  presentStudentIds: z.array(z.string()),
  missingStudentIds: z.array(z.string()),
  /** At the assembly point though not expected in the room. */
  extraStudentIds: z.array(z.string()),
  note: z.string().nullable(),
  recordedBy: z.string(),
  recordedAt: z.string(),
  cancellation: CancellationSchema,
});
export type EvacuationRollCall = z.infer<typeof EvacuationRollCallSchema>;

/** The year's evacuations by class, for the presidenza: every class, even without one. */
export const EvacuationSummarySchema = z.object({
  schoolYearId: z.string(),
  classes: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      drills: z.number(),
      other: z.number(),
      withMissing: z.number(),
      lastOn: z.string().nullable(),
    }),
  ),
});
export type EvacuationSummary = z.infer<typeof EvacuationSummarySchema>;
