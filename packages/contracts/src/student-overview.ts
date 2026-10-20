import { z } from 'zod';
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
});

/** What a family, the student or a teacher sees of one student. Hidden entries are filtered out. */
export const StudentOverviewSchema = z.object({
  student: z.object({ id: z.string(), givenName: z.string(), familyName: z.string() }),
  classGroupId: z.string().nullable(),
  grades: z.array(GradeSchema),
  averages: z.array(SubjectAverageSchema),
  attendance: z.array(AttendanceEventSchema),
  validity: AttendanceValiditySchema,
  notes: z.array(NoteSchema),
});

export type StudentOverview = z.infer<typeof StudentOverviewSchema>;
export type AttendanceValidityResponse = z.infer<typeof AttendanceValiditySchema>;
