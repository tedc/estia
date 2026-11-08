import { z } from 'zod';
import { DateSchema } from './common';
import { AttendanceEventSchema, GradeSchema, NoteSchema } from './register';

export const SubjectAverageSchema = z.object({
  subjectId: z.string(),
  subjectName: z.string(),
  average: z.number().nullable(),
  gradeCount: z.number(),
});

export const AttendanceValiditySchema = z.object({
  status: z.enum(['ok', 'at_risk', 'over_limit', 'unknown']),
  allowedAbsentMinutes: z.number().nullable(),
  countedAbsentMinutes: z.number(),
  remainingMinutes: z.number().nullable(),
  /** Withdrawn after 15 March: the year is not valid (SEG-3). */
  withdrawnOn: z.string().optional(),
  /** The monte ore the limit is computed on, in minutes (null: unknown). */
  annualMinutes: z.number().nullable().optional(),
  /** `personal`: the student's own monte ore (TT-2); `class`: the class one. */
  annualMinutesSource: z.enum(['class', 'personal']).optional(),
});

/** What a family, the student or a teacher sees of one student. Hidden entries are filtered out. */
export const StudentOverviewSchema = z.object({
  student: z.object({ id: z.string(), givenName: z.string(), familyName: z.string() }),
  classGroupId: z.string().nullable(),
  grades: z.array(GradeSchema),
  averages: z.array(SubjectAverageSchema),
  /** The school's pass mark for averages: a subject under it is flagged. */
  passMark: z.number().optional(),
  attendance: z.array(AttendanceEventSchema),
  validity: AttendanceValiditySchema,
  notes: z.array(NoteSchema),
});

export type StudentOverview = z.infer<typeof StudentOverviewSchema>;
export type AttendanceValidityResponse = z.infer<typeof AttendanceValiditySchema>;

/** What was done in class, as a family or the student sees it: topic and homework, no signatures. */
export const StudentLessonSchema = z.object({
  id: z.string(),
  date: z.string(),
  slot: z.number(),
  subjectId: z.string(),
  subjectName: z.string(),
  topic: z.string(),
  assignments: z.array(z.object({ dueOn: z.string(), text: z.string() })),
});
export const StudentLessonsQuerySchema = z
  .object({ from: DateSchema, to: DateSchema })
  .refine((q) => q.from <= q.to, { message: 'from must not follow to' })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= 62 * 86_400_000, {
    message: 'at most two months at a time',
  });
export type StudentLesson = z.infer<typeof StudentLessonSchema>;
export type StudentLessonsQuery = z.infer<typeof StudentLessonsQuerySchema>;
