import { z } from 'zod';
import { DateSchema, idOf } from './common';

const ValidityStatusSchema = z.enum(['ok', 'at_risk', 'over_limit', 'unknown']);

export const ClassAttendanceStatsSchema = z.object({
  classGroupId: z.string(),
  annualMinutes: z.number().nullable(),
  summary: z.object({
    ok: z.number(),
    at_risk: z.number(),
    over_limit: z.number(),
    unknown: z.number(),
  }),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      status: ValidityStatusSchema,
      countedAbsentMinutes: z.number(),
      allowedAbsentMinutes: z.number().nullable(),
      /** Share of the annual timetable missed (deroghe excluded); `null` without a monte ore. */
      share: z.number().nullable(),
    }),
  ),
});

export const RISK_SIGNALS = [
  'absences',
  'grades_falling',
  'notes',
  'insufficient_subjects',
] as const;

export const ClassRiskSchema = z.object({
  classGroupId: z.string(),
  /**
   * Whether the school shows the signals to this reader (`dropoutAudience` of
   * `/school/risk-settings`): when `false`, `students` is empty and nothing was computed.
   */
  shown: z.boolean(),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      level: z.enum(['attention', 'high']),
      signals: z.array(z.enum(RISK_SIGNALS)),
    }),
  ),
});

const DistributionSchema = z.array(z.object({ grade: z.number(), count: z.number() }));

export const GradeStatsSchema = z.object({
  from: z.string(),
  to: z.string(),
  subjects: z.array(
    z.object({
      subjectId: z.string(),
      subjectName: z.string(),
      count: z.number(),
      average: z.number().nullable(),
      distribution: DistributionSchema,
    }),
  ),
});

export const SchoolStatsSchema = z.object({
  schoolYearId: z.string(),
  /** Whether the school computes the dropout signals: when `false`, `dropoutHigh` is 0. */
  dropoutShown: z.boolean(),
  classes: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      students: z.number(),
      validityAtRisk: z.number(),
      validityOverLimit: z.number(),
      dropoutHigh: z.number(),
    }),
  ),
});

export const UnsignedHoursStatsSchema = z.object({
  from: z.string(),
  to: z.string(),
  teachers: z.array(
    z.object({
      teacherId: z.string(),
      displayName: z.string(),
      expected: z.number(),
      signed: z.number(),
      unsigned: z.number(),
    }),
  ),
});

export type ClassAttendanceStats = z.infer<typeof ClassAttendanceStatsSchema>;
export type ClassRisk = z.infer<typeof ClassRiskSchema>;
export type GradeStats = z.infer<typeof GradeStatsSchema>;
export type SchoolStats = z.infer<typeof SchoolStatsSchema>;
export type UnsignedHoursStats = z.infer<typeof UnsignedHoursStatsSchema>;

/**
 * The averages of one subject in a class between two dates (a period, or the year): weighted as
 * the register weighs them, with the class average and how many are under the school's pass mark.
 */
export const ClassAveragesQuerySchema = z
  .object({
    subjectId: idOf('subject'),
    from: DateSchema.optional(),
    to: DateSchema.optional(),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: 'from must not follow to' });
export const ClassAveragesSchema = z.object({
  classGroupId: z.string(),
  subjectId: z.string(),
  from: z.string(),
  to: z.string(),
  /** The school's pass mark (`GET /school/grade-settings`). */
  passMark: z.number(),
  students: z.array(
    z.object({
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      /** Null without grades in the range. */
      average: z.number().nullable(),
      grades: z.number(),
    }),
  ),
  /** The mean of the students' averages; null when no student has one. */
  classAverage: z.number().nullable(),
  belowPassMark: z.number(),
});
export type ClassAveragesQuery = z.infer<typeof ClassAveragesQuerySchema>;
export type ClassAverages = z.infer<typeof ClassAveragesSchema>;
