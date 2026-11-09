import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { ATTENDANCE_KINDS } from './register';

/**
 * The period of a count of absences in the lessons of a subject (REG-9): a period of the
 * scrutinio, two dates, or (neither) the school year of the class.
 */
export const SubjectAbsencesQuerySchema = z
  .object({
    subjectId: idOf('subject').optional(),
    periodId: idOf('period').optional(),
    from: DateSchema.optional(),
    to: DateSchema.optional(),
  })
  .refine((q) => (q.from === undefined) === (q.to === undefined), {
    message: 'from and to go together',
  })
  .refine((q) => !(q.periodId && q.from), { message: 'either periodId or from and to' })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'from must not follow to' });
export type SubjectAbsencesQuery = z.infer<typeof SubjectAbsencesQuerySchema>;

/** The class count needs the subject. */
export const ClassSubjectAbsencesQuerySchema = z
  .object({
    subjectId: idOf('subject'),
    periodId: idOf('period').optional(),
    from: DateSchema.optional(),
    to: DateSchema.optional(),
  })
  .refine((q) => (q.from === undefined) === (q.to === undefined), {
    message: 'from and to go together',
  })
  .refine((q) => !(q.periodId && q.from), { message: 'either periodId or from and to' })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'from must not follow to' });
export type ClassSubjectAbsencesQuery = z.infer<typeof ClassSubjectAbsencesQuerySchema>;

/** The totals of one student in one subject. */
export const SubjectAbsenceTotalsSchema = z.object({
  /** Lessons of the subject held for the student (enrolled, in their group, not cancelled). */
  heldLessons: z.number(),
  heldMinutes: z.number(),
  /** Lessons with minutes that count as missed. */
  missedLessons: z.number(),
  missedMinutes: z.number(),
  /** Share of the held minutes missed, 0..1; null without lessons held. */
  share: z.number().nullable(),
});

/** A lesson missed (all of it or in part). */
export const MissedLessonSchema = z.object({
  lessonId: z.string(),
  date: z.string(),
  slot: z.number(),
  durationMinutes: z.number(),
  /** The minutes that count, after the school's choice. */
  missedMinutes: z.number(),
  /** The minutes actually missed. */
  actualMinutes: z.number(),
  /** Why: the act of the day. New values may be added, clients tolerate them. */
  reason: z.enum(ATTENDANCE_KINDS),
  eventId: z.string(),
  /** False under a standing permission (no justification needed). */
  requiresJustification: z.boolean(),
  justified: z.boolean(),
});
export type MissedLesson = z.infer<typeof MissedLessonSchema>;

export const StudentSubjectAbsenceSchema = SubjectAbsenceTotalsSchema.extend({
  subjectId: z.string(),
  subjectName: z.string(),
  /** A subject the reader teaches in the class («nelle mie ore»). */
  mine: z.boolean(),
  lessons: z.array(MissedLessonSchema),
});
export type StudentSubjectAbsence = z.infer<typeof StudentSubjectAbsenceSchema>;

/**
 * A student's absences subject by subject: a teacher reads the subjects they teach in the class,
 * the coordinator, the presidenza and the office every subject of the class.
 */
export const StudentSubjectAbsencesSchema = z.object({
  studentId: z.string(),
  classGroupId: z.string().nullable(),
  from: z.string(),
  to: z.string(),
  /** The reader sees every subject of the class (coordinator, presidenza, office). */
  allSubjects: z.boolean(),
  subjects: z.array(StudentSubjectAbsenceSchema),
});
export type StudentSubjectAbsences = z.infer<typeof StudentSubjectAbsencesSchema>;

/** The class at a glance in one subject: the number on each student's name. */
export const ClassSubjectAbsencesSchema = z.object({
  classGroupId: z.string(),
  subjectId: z.string(),
  from: z.string(),
  to: z.string(),
  students: z.array(SubjectAbsenceTotalsSchema.extend({ studentId: z.string() })),
});
export type ClassSubjectAbsences = z.infer<typeof ClassSubjectAbsencesSchema>;
