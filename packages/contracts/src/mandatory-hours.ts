import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { LESSON_TAGS } from './register';

/** Progress of a class towards the hours required across subjects, from its tagged lessons. */
export const MandatoryHoursSchema = z.object({
  classGroupId: z.string(),
  schoolYearId: z.string(),
  /** Year of course; null for a section of the infanzia (ORD-2). */
  level: z.number().nullable(),
  requirements: z.array(
    z.object({
      tag: z.enum(LESSON_TAGS),
      requiredMinutes: z.number().nullable(),
      doneMinutes: z.number(),
      remainingMinutes: z.number().nullable(),
      /** Only curricular hours count at this level, so the register shows the whole count. */
      curricularOnly: z.boolean(),
      /** Minutes of activities outside the timetable counted (orientation in years I and II). */
      extracurricularMinutes: z.number().optional(),
      byTeacher: z.array(
        z.object({ teacherId: z.string(), teacherName: z.string(), minutes: z.number() }),
      ),
    }),
  ),
});

/** An activity of the class outside the timetable (orientation in years I and II). */
export const CreateExtracurricularActivitySchema = z.object({
  tag: z.enum(LESSON_TAGS),
  date: DateSchema,
  minutes: z.number().int().min(1).max(600),
  description: z.string().trim().min(3).max(500),
});

export const CreatePctoActivitySchema = z
  .object({
    studentId: idOf('student'),
    schoolYearId: idOf('schoolYear'),
    activity: z.string().trim().min(3).max(500),
    startsOn: DateSchema,
    endsOn: DateSchema,
    /** Up to two decimals: 2.5 = two hours and a half. */
    hours: z.number().positive().max(400),
    tutorName: z.string().trim().min(2).max(200),
  })
  .refine((v) => v.startsOn <= v.endsOn, {
    message: 'startsOn must not follow endsOn',
    path: ['endsOn'],
  });

export const PctoActivitySchema = z.object({
  id: z.string(),
  studentId: z.string(),
  schoolYearId: z.string(),
  activity: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  minutes: z.number(),
  tutorName: z.string(),
  recordedBy: z.string(),
  cancellation: CancellationSchema,
});

/** A student's PCTO activities and their total (cancelled ones listed, not counted). */
export const StudentPctoSchema = z.object({
  studentId: z.string(),
  activities: z.array(PctoActivitySchema),
  totalMinutes: z.number(),
  /** The minimum of the student's course over the last three years; null if not known. */
  requiredMinutes: z.number().nullable().optional(),
});

/** PCTO hours of every student of every class of a year: for the PCTO referent. */
export const PctoOverviewSchema = z.object({
  schoolYearId: z.string(),
  classes: z.array(
    z.object({
      classGroupId: z.string(),
      className: z.string(),
      students: z.array(
        z.object({ studentId: z.string(), studentName: z.string(), totalMinutes: z.number() }),
      ),
    }),
  ),
});

export type MandatoryHours = z.infer<typeof MandatoryHoursSchema>;
export type PctoOverview = z.infer<typeof PctoOverviewSchema>;
export type CreatePctoActivity = z.infer<typeof CreatePctoActivitySchema>;
export type CreateExtracurricularActivity = z.infer<typeof CreateExtracurricularActivitySchema>;
export type PctoActivity = z.infer<typeof PctoActivitySchema>;
export type StudentPcto = z.infer<typeof StudentPctoSchema>;
