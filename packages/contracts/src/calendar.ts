import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const CALENDAR_CLOSURE_KINDS = [
  'local_holiday',
  'vacation',
  'school_closure',
  'suspension',
] as const;
export const ANNUAL_MINUTES_BASES = ['teaching_weeks', 'calendar'] as const;

/** Why a day has no lessons. */
export const NO_LESSON_REASONS = [
  'outside_lessons',
  'not_a_lesson_weekday',
  'national_holiday',
  ...CALENDAR_CLOSURE_KINDS,
  // The class is on a field trip (packages/contracts/src/trips.ts).
  'field_trip',
] as const;

export const CalendarSettingsSchema = z.object({
  /** ISO weekdays with lessons, 1 = Monday. */
  lessonWeekdays: z
    .array(z.number().int().min(1).max(7))
    .min(1)
    .max(7)
    .refine((days) => new Set(days).size === days.length, 'weekdays repeated'),
  annualMinutesBasis: z.enum(ANNUAL_MINUTES_BASES),
});

export const LessonDatesSchema = z
  .object({ lessonsStartOn: DateSchema, lessonsEndOn: DateSchema })
  .refine((v) => v.lessonsStartOn < v.lessonsEndOn, {
    message: 'lessonsStartOn must precede lessonsEndOn',
    path: ['lessonsEndOn'],
  });

export const CreateCalendarClosureSchema = z.object({
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(CALENDAR_CLOSURE_KINDS),
  startsOn: DateSchema,
  endsOn: DateSchema,
  /** Only one campus (plesso), or only one class; neither = the whole school. */
  campusId: idOf('campus').optional(),
  classGroupId: idOf('classGroup').optional(),
  description: z.string().trim().min(3).max(300),
});

export const CalendarClosureSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(CALENDAR_CLOSURE_KINDS),
  startsOn: z.string(),
  endsOn: z.string(),
  campusId: z.string().nullable(),
  classGroupId: z.string().nullable(),
  description: z.string(),
  cancellation: CancellationSchema,
});

/** A day with lessons although not a lesson weekday (a recovery Saturday). */
export const CreateCalendarExtraDaySchema = z.object({
  schoolYearId: idOf('schoolYear'),
  date: DateSchema,
  campusId: idOf('campus').optional(),
  classGroupId: idOf('classGroup').optional(),
  description: z.string().trim().min(3).max(300),
});
export const CalendarExtraDaySchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  date: z.string(),
  campusId: z.string().nullable(),
  classGroupId: z.string().nullable(),
  description: z.string(),
  cancellation: CancellationSchema,
});

export const HolidaySchema = z.object({ date: z.string(), name: z.string() });

/** The calendar of a school year: settings, national holidays, closures, lesson days. */
export const SchoolCalendarSchema = z.object({
  schoolYearId: z.string(),
  lessonsStartOn: z.string().nullable(),
  lessonsEndOn: z.string().nullable(),
  lessonWeekdays: z.array(z.number()),
  annualMinutesBasis: z.enum(ANNUAL_MINUTES_BASES),
  nationalHolidays: z.array(HolidaySchema),
  closures: z.array(CalendarClosureSchema),
  extraDays: z.array(CalendarExtraDaySchema).optional(),
  /** Lesson days for the whole school (closures of a campus or class not subtracted). */
  lessonDays: z.number(),
});

export const CalendarDaySchema = z.object({
  date: z.string(),
  lessonDay: z.boolean(),
  reason: z.enum(NO_LESSON_REASONS).nullable(),
  name: z.string().nullable(),
});

export const ClassCalendarSchema = z.object({
  classGroupId: z.string(),
  from: z.string(),
  to: z.string(),
  lessonDays: z.number(),
  days: z.array(CalendarDaySchema),
});

export type CalendarSettings = z.infer<typeof CalendarSettingsSchema>;
export type LessonDates = z.infer<typeof LessonDatesSchema>;
export type CreateCalendarClosure = z.infer<typeof CreateCalendarClosureSchema>;
export type CalendarClosure = z.infer<typeof CalendarClosureSchema>;
export type CreateCalendarExtraDay = z.infer<typeof CreateCalendarExtraDaySchema>;
export type CalendarExtraDay = z.infer<typeof CalendarExtraDaySchema>;
export type SchoolCalendar = z.infer<typeof SchoolCalendarSchema>;
export type CalendarDay = z.infer<typeof CalendarDaySchema>;
export type ClassCalendar = z.infer<typeof ClassCalendarSchema>;
