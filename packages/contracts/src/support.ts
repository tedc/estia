import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const SUPPORT_COURSE_KINDS = ['recovery_course', 'help_desk', 'enrichment'] as const;
export const SUPPORT_OUTCOMES = ['recovered', 'partially_recovered', 'not_recovered'] as const;

export const CreateSupportCourseSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(SUPPORT_COURSE_KINDS),
  /** Required for recovery courses and help desks. */
  subjectId: idOf('subject').optional(),
  title: z.string().trim().min(3).max(200),
  teacherId: idOf('user'),
  startsOn: DateSchema,
  endsOn: DateSchema,
  capacity: z.number().int().min(1).max(500).optional(),
});

export const EnrollSupportSchema = z.object({
  studentId: idOf('student'),
  /** The debt (carenza) of the final scrutinio the course is for. */
  debtId: idOf('scrutinyDebt').optional(),
});

export const CreateSupportSessionSchema = z.object({
  date: DateSchema,
  durationMinutes: z.number().int().min(1).max(480),
  topic: z.string().trim().min(3).max(1000),
  /** Enrollments present; every other enrolled student is absent. */
  presentEnrollmentIds: z.array(idOf('supportEnrollment')).max(500).default([]),
});

export const SupportOutcomeRequestSchema = z.object({
  outcome: z.enum(SUPPORT_OUTCOMES),
  note: z.string().trim().max(2000).optional(),
});

const AttendanceSummarySchema = z.object({
  sessions: z.number(),
  attended: z.number(),
  minutes: z.number(),
  attendedMinutes: z.number(),
  rate: z.number().nullable(),
});

export const SupportCourseSummarySchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(SUPPORT_COURSE_KINDS),
  subjectId: z.string().nullable(),
  title: z.string(),
  teacherId: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  capacity: z.number().nullable(),
  enrolled: z.number(),
  cancellation: CancellationSchema,
});

export const SupportCourseSchema = SupportCourseSummarySchema.extend({
  sessions: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      durationMinutes: z.number(),
      topic: z.string(),
      cancellation: CancellationSchema,
    }),
  ),
  enrollments: z.array(
    z.object({
      id: z.string(),
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      debtId: z.string().nullable(),
      attendance: AttendanceSummarySchema,
      outcome: z.enum(SUPPORT_OUTCOMES).nullable(),
      outcomeNote: z.string().nullable(),
      cancellation: CancellationSchema,
    }),
  ),
});

/** Debts in the course's subject, of students not yet enrolled: who the course is for. */
export const CandidateDebtSchema = z.object({
  debtId: z.string(),
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string(),
  grade: z.number(),
  note: z.string().nullable(),
  /** The family declared it will not use the recovery course, and on which day (REC-2). */
  optedOut: z.boolean(),
  optedOutOn: z.string().nullable(),
  /** The standing declaration, to withdraw it. */
  optOutId: z.string().nullable(),
});

export const StudentSupportSchema = z.object({
  enrollmentId: z.string(),
  courseId: z.string(),
  kind: z.enum(SUPPORT_COURSE_KINDS),
  title: z.string(),
  subjectId: z.string().nullable(),
  startsOn: z.string(),
  endsOn: z.string(),
  debtId: z.string().nullable(),
  attendance: AttendanceSummarySchema,
  outcome: z.enum(SUPPORT_OUTCOMES).nullable(),
  outcomeNote: z.string().nullable(),
});

export type CreateSupportCourse = z.infer<typeof CreateSupportCourseSchema>;
export type EnrollSupport = z.infer<typeof EnrollSupportSchema>;
export type CreateSupportSession = z.infer<typeof CreateSupportSessionSchema>;
export type SupportOutcomeRequest = z.infer<typeof SupportOutcomeRequestSchema>;
export type SupportCourseSummary = z.infer<typeof SupportCourseSummarySchema>;
export type SupportCourse = z.infer<typeof SupportCourseSchema>;
export type CandidateDebt = z.infer<typeof CandidateDebtSchema>;
export type StudentSupport = z.infer<typeof StudentSupportSchema>;
