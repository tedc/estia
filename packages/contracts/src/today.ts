import { z } from 'zod';
import { NO_LESSON_REASONS } from './calendar';
import { ATTENDANCE_KINDS } from './register';

/**
 * An hour still to sign. `basis` says how it was found: from the weekly timetable (exact slot)
 * or, for classes without one, from the teaching post (no lesson of that subject signed today).
 */
export const UnsignedHourSchema = z.object({
  classGroupId: z.string(),
  className: z.string(),
  subjectId: z.string(),
  subjectName: z.string(),
  slot: z.number().nullable(),
  /** `substitution`: an hour the teacher covers for an absent colleague. */
  basis: z.enum(['timetable', 'teaching', 'substitution']),
});

export const PendingJustificationSchema = z.object({
  justificationId: z.string(),
  attendanceEventId: z.string(),
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string(),
  eventDate: z.string(),
  eventKind: z.enum(ATTENDANCE_KINDS),
  reason: z.string(),
  /** The dedicated motive (`JUSTIFICATION_MOTIVES`), null for an ordinary justification. */
  motive: z.string().nullable().default(null),
  /** The school proposes the derogation for this motive (student-athletes); the coordinator decides. */
  suggestsDerogation: z.boolean().default(false),
  justifiedAt: z.string(),
});

export const RiskReasonSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('attendance'), status: z.enum(['at_risk', 'over_limit']) }),
  z.object({
    kind: z.literal('low_average'),
    subjectId: z.string(),
    subjectName: z.string(),
    average: z.number(),
  }),
]);

export const StudentAtRiskSchema = z.object({
  studentId: z.string(),
  givenName: z.string(),
  familyName: z.string(),
  classGroupId: z.string(),
  reasons: z.array(RiskReasonSchema),
});

/** The teacher's to-do list for today: what to do, not just what happened. */
export const TodayResponseSchema = z.object({
  date: z.string(),
  unsignedHours: z.array(UnsignedHourSchema),
  pendingJustifications: z.array(PendingJustificationSchema),
  studentsAtRisk: z.array(StudentAtRiskSchema),
  /** Classes of the teacher with no lessons that day (holiday, closure, suspension). */
  classesWithoutLessons: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      reason: z.enum(NO_LESSON_REASONS),
      name: z.string().nullable(),
    }),
  ),
});

export type UnsignedHour = z.infer<typeof UnsignedHourSchema>;
export type PendingJustification = z.infer<typeof PendingJustificationSchema>;
export type StudentAtRisk = z.infer<typeof StudentAtRiskSchema>;
export type TodayResponse = z.infer<typeof TodayResponseSchema>;
