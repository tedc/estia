import { z } from 'zod';
import { idOf } from './common';
import { TEACHING_KINDS } from './structure';

// Kept in sync with packages/domain/src/timetable-solver.ts (a test in apps/api checks it).
export const SCHOOL_PROFILES = ['liceo', 'tecnico', 'professionale', 'artistico'] as const;

const Weekday = z.number().int().min(1).max(6);
const Slot = z.number().int().min(1).max(12);

/** The school's own weights over those of its profile (ORA-1): 0 switches a preference off. */
export const TimetableWeightsSchema = z
  .object({
    gap: z.number().min(0).max(1000),
    block: z.number().min(0).max(1000),
    repeat: z.number().min(0).max(1000),
    wish: z.number().min(0).max(1000),
    uneven: z.number().min(0).max(1000),
  })
  .partial();
export type TimetableWeights = z.infer<typeof TimetableWeightsSchema>;

/** The school week of a year for the generator. */
export const SaveTimetableSettingsSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  /** ISO weekdays: [1..5] for the short week, [1..6] with Saturday. */
  days: z.array(Weekday).min(1).max(6),
  morningSlots: z.number().int().min(1).max(8),
  /** Days with an afternoon; empty for a morning-only school. */
  afternoonDays: z.array(Weekday).max(6).default([]),
  afternoonSlots: z.number().int().min(0).max(6).default(0),
  profile: z.enum(SCHOOL_PROFILES),
  /** Whether the teachers' wishes (desiderata) count. */
  acceptsWishes: z.boolean().default(false),
  weights: TimetableWeightsSchema.optional(),
});
export type SaveTimetableSettings = z.infer<typeof SaveTimetableSettingsSchema>;

/** The weekly load of a teaching post: hours, preferred block, rooms. */
export const SaveTeachingLoadSchema = z.object({
  weeklyHours: z.number().int().min(1).max(40),
  /** 1 single hours; 2 or 3 consecutive hours for a laboratory. */
  blockSize: z.number().int().min(1).max(3).nullable().default(null),
  maxPerDay: z.number().int().min(1).max(8).nullable().default(null),
  /** Laboratories or gym it may use: one per hour of the lesson. */
  roomIds: z.array(idOf('resource')).max(20).default([]),
});
export type SaveTeachingLoad = z.infer<typeof SaveTeachingLoadSchema>;

/** Hours away (hard) and wishes (desiderata) of a teacher for a year. */
export const SaveTeacherTermsSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  unavailable: z
    .array(z.object({ day: Weekday, slot: Slot }))
    .max(72)
    .default([]),
  maxPerDay: z.number().int().min(1).max(8).nullable().default(null),
  /** A free day among these (giorno libero). */
  freeDayAmong: z.array(Weekday).max(6).default([]),
  /** Entry from this hour: 2 = from the second hour. */
  startFrom: Slot.nullable().default(null),
  /** Exit by this hour. */
  endBy: Slot.nullable().default(null),
});
export type SaveTeacherTerms = z.infer<typeof SaveTeacherTermsSchema>;

const Updated = { updatedAt: z.string(), updatedByName: z.string() };

export const TimetableSettingsSchema = z.object({
  id: z.string(),
  days: z.array(z.number()),
  morningSlots: z.number(),
  afternoonDays: z.array(z.number()),
  afternoonSlots: z.number(),
  profile: z.enum(SCHOOL_PROFILES),
  acceptsWishes: z.boolean(),
  weights: TimetableWeightsSchema.nullable(),
  ...Updated,
});
export type TimetableSettings = z.infer<typeof TimetableSettingsSchema>;

export const TimetablePlanningSchema = z.object({
  schoolYearId: z.string(),
  /** Null until the school sets its week. */
  settings: TimetableSettingsSchema.nullable(),
  /** The teaching posts of the year to place; support posts follow the students and stay out. */
  posts: z.array(
    z.object({
      teachingId: z.string(),
      kind: z.enum(TEACHING_KINDS),
      classGroupId: z.string(),
      className: z.string(),
      subjectId: z.string(),
      subjectName: z.string(),
      teacherId: z.string(),
      teacherName: z.string(),
      load: z
        .object({
          weeklyHours: z.number(),
          blockSize: z.number().nullable(),
          maxPerDay: z.number().nullable(),
          roomIds: z.array(z.string()),
        })
        .nullable(),
    }),
  ),
  teachers: z.array(
    z.object({
      teacherId: z.string(),
      name: z.string(),
      terms: z
        .object({
          unavailable: z.array(z.object({ day: z.number(), slot: z.number() })),
          maxPerDay: z.number().nullable(),
          freeDayAmong: z.array(z.number()),
          startFrom: z.number().nullable(),
          endBy: z.number().nullable(),
          wishesSentAt: z.string().nullable(),
        })
        .nullable(),
    }),
  ),
  /** Laboratories, gyms and rooms the posts may use. */
  rooms: z.array(z.object({ id: z.string(), kind: z.string(), name: z.string() })),
  /** Weekly hours of each class, from the loads, to compare with the week. */
  classHours: z.array(
    z.object({ classGroupId: z.string(), className: z.string(), hours: z.number() }),
  ),
});
export type TimetablePlanning = z.infer<typeof TimetablePlanningSchema>;
