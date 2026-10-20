import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

export const GRADE_KINDS = ['written', 'oral', 'practical', 'graphic'] as const;
export const ATTENDANCE_KINDS = ['absence', 'late_entry', 'early_exit', 'hourly_absence'] as const;
export const NOTE_KINDS = ['disciplinary', 'didactic'] as const;

export const CreateLessonSchema = z.object({
  classGroupId: idOf('classGroup'),
  studyGroupId: idOf('studyGroup').optional(),
  subjectId: idOf('subject'),
  date: DateSchema,
  slot: z.number().int().min(1).max(12),
  durationMinutes: z.number().int().min(1).max(240).default(60),
  topic: z.string().trim().max(2000).default(''),
  homework: z.string().trim().max(2000).optional(),
});
export const LessonSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  studyGroupId: z.string().nullable(),
  subjectId: z.string(),
  date: z.string(),
  slot: z.number(),
  durationMinutes: z.number(),
  topic: z.string(),
  homework: z.string().nullable(),
  signedBy: z.array(z.string()),
  cancellation: CancellationSchema,
});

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
  minutes: z.number().int().min(1).max(600).optional(),
});
export const AttendanceEventSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  date: z.string(),
  kind: z.enum(ATTENDANCE_KINDS),
  slot: z.number().nullable(),
  minutes: z.number().nullable(),
  justified: z.boolean(),
  cancellation: CancellationSchema,
});

export const CreateJustificationSchema = z.object({
  attendanceEventId: idOf('absence'),
  reason: z.string().trim().min(3).max(1000),
});
export const AcceptJustificationSchema = z.object({
  countsAsDerogation: z.boolean().default(false),
});

export const CreateNoteSchema = z.object({
  classGroupId: idOf('classGroup'),
  kind: z.enum(NOTE_KINDS),
  date: DateSchema,
  text: z.string().trim().min(3).max(4000),
  /** Empty: the note concerns the whole class. */
  studentIds: z.array(idOf('student')).default([]),
  visibleToFamily: z.boolean().default(true),
});
export const NoteSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  kind: z.enum(NOTE_KINDS),
  date: z.string(),
  text: z.string(),
  authorId: z.string(),
  studentIds: z.array(z.string()),
  visibleToFamily: z.boolean(),
  cancellation: CancellationSchema,
});

export type CreateLesson = z.infer<typeof CreateLessonSchema>;
export type Lesson = z.infer<typeof LessonSchema>;
export type CreateGrade = z.infer<typeof CreateGradeSchema>;
export type Grade = z.infer<typeof GradeSchema>;
export type CreateAttendanceEvent = z.infer<typeof CreateAttendanceEventSchema>;
export type AttendanceEvent = z.infer<typeof AttendanceEventSchema>;
export type CreateJustification = z.infer<typeof CreateJustificationSchema>;
export type AcceptJustification = z.infer<typeof AcceptJustificationSchema>;
export type CreateNote = z.infer<typeof CreateNoteSchema>;
export type Note = z.infer<typeof NoteSchema>;
