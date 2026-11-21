import { z } from 'zod';
import { CALENDAR_CLOSURE_KINDS } from './calendar';
import { CancellationSchema, ClockSchema, DateSchema, idOf } from './common';
import { MonthSchema } from './extra-hours';

// Kept in sync with packages/domain/src/staff-attendance.ts (a test in apps/api checks it).
export const CLOCK_RECORDINGS = ['paper', 'digital', 'both'] as const;
export const CLOCK_SOURCES = ['sheet', 'device', 'api', 'manual'] as const;
export const CLOCK_DIRECTIONS = ['in', 'out'] as const;
export const SCHEDULE_KINDS = ['shift', 'return'] as const;
export const CLOCK_FILE_FORMATS = ['csv'] as const;
export const REST_REQUEST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export const ATTENDANCE_DAY_STATUSES = [
  'off',
  'absent',
  'worked',
  'closed',
  'future',
  'missing',
  'unpaired',
] as const;

/**
 * Presenze del personale (PERS-13), the school's choices: the paper sign-in sheet, the clock-ins
 * of a reader, or both; the tolerance on a shortfall of the day, the minimum and the blocks of
 * overtime; the kinds of closure that are a day off for the personnel.
 */
export const StaffAttendanceSettingsSchema = z.object({
  recording: z.enum(CLOCK_RECORDINGS),
  toleranceMinutes: z.number().int().min(0).max(120),
  overtimeMinimumMinutes: z.number().int().min(0).max(240),
  overtimeBlockMinutes: z.number().int().min(1).max(60),
  offClosureKinds: z.array(z.enum(CALENDAR_CLOSURE_KINDS)).max(CALENDAR_CLOSURE_KINDS.length),
  /**
   * Whether the office of the personnel records its own clock-ins, closes its own month and
   * credits its own hour bank (SEC-14). False by default: someone else records them. Left out by
   * an older client, the school's choice stays.
   */
  selfRecording: z.boolean().optional(),
});
export type StaffAttendanceSettings = z.infer<typeof StaffAttendanceSettingsSchema>;

/** A block of the service timetable: a shift (turno) or a return (rientro) on a weekday. */
export const StaffScheduleSchema = z.object({
  id: z.string(),
  userId: z.string(),
  /** ISO: 1 = Monday … 7 = Sunday. */
  weekday: z.number(),
  kind: z.string(),
  startsAt: z.string(),
  endsAt: z.string(),
  validFrom: z.string(),
  validTo: z.string().nullable(),
  note: z.string().nullable(),
  cancellation: CancellationSchema,
});
export type StaffSchedule = z.infer<typeof StaffScheduleSchema>;

export const CreateStaffScheduleSchema = z.object({
  userId: idOf('user'),
  weekday: z.number().int().min(1).max(7),
  kind: z.enum(SCHEDULE_KINDS),
  startsAt: ClockSchema,
  endsAt: ClockSchema,
  validFrom: DateSchema,
  validTo: DateSchema.optional(),
  note: z.string().trim().min(1).max(200).optional(),
});
export type CreateStaffSchedule = z.infer<typeof CreateStaffScheduleSchema>;

export const StaffBadgeSchema = z.object({
  id: z.string(),
  userId: z.string(),
  userName: z.string(),
  code: z.string(),
  cancellation: CancellationSchema,
});
export type StaffBadge = z.infer<typeof StaffBadgeSchema>;

export const CreateStaffBadgeSchema = z.object({
  userId: idOf('user'),
  code: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z-]{1,32}$/, 'letters, digits and dashes'),
});
export type CreateStaffBadge = z.infer<typeof CreateStaffBadgeSchema>;

export const StaffClockInSchema = z.object({
  id: z.string(),
  userId: z.string(),
  date: z.string(),
  time: z.string(),
  direction: z.string(),
  source: z.string(),
  reason: z.string().nullable(),
  note: z.string().nullable(),
  batchId: z.string().nullable(),
  recordedBy: z.string(),
  recordedAt: z.string(),
  cancellation: CancellationSchema,
});
export type StaffClockIn = z.infer<typeof StaffClockInSchema>;

/**
 * One clock-in written by the office: transcribed from the paper sheet (`sheet`), or a correction
 * by hand (`manual`), which needs its reason. Which sources count is the school's choice.
 */
export const CreateStaffClockInSchema = z
  .object({
    userId: idOf('user'),
    date: DateSchema,
    time: ClockSchema,
    direction: z.enum(CLOCK_DIRECTIONS),
    source: z.enum(['sheet', 'manual']),
    reason: z.string().trim().min(3).max(500).optional(),
    note: z.string().trim().min(1).max(200).optional(),
  })
  .refine((c) => c.source !== 'manual' || c.reason !== undefined, {
    message: 'a correction by hand needs its reason',
    path: ['reason'],
  });
export type CreateStaffClockIn = z.infer<typeof CreateStaffClockInSchema>;

/** The file of a badge reader, as text (driver `format`). */
export const ImportClockFileSchema = z.object({
  format: z.enum(CLOCK_FILE_FORMATS).default('csv'),
  content: z.string().min(1).max(2_000_000),
});
export type ImportClockFile = z.input<typeof ImportClockFileSchema>;

/** Clock-ins pushed by the API of a reader: by badge code (or the person's id). */
export const ClockBatchSchema = z.object({
  punches: z
    .array(
      z
        .object({
          badge: z
            .string()
            .regex(/^[0-9A-Za-z-]{1,32}$/)
            .optional(),
          userId: idOf('user').optional(),
          date: DateSchema,
          time: ClockSchema,
          direction: z.enum(CLOCK_DIRECTIONS),
        })
        .refine((p) => (p.badge === undefined) !== (p.userId === undefined), {
          message: 'either badge or userId',
        }),
    )
    .min(1)
    .max(5000),
});
export type ClockBatch = z.infer<typeof ClockBatchSchema>;

export const ClockImportResultSchema = z.object({
  batchId: z.string(),
  imported: z.number(),
  /** Already in the register: taken once. */
  duplicates: z.number(),
  /** Lines (or items, from 1) not taken, with why. */
  errors: z.array(z.object({ line: z.number(), message: z.string() })),
});
export type ClockImportResult = z.infer<typeof ClockImportResultSchema>;

const MinutesTotalsShape = {
  expectedMinutes: z.number(),
  workedMinutes: z.number(),
  lateMinutes: z.number(),
  owedMinutes: z.number(),
  overtimeMinutes: z.number(),
};

export const AttendanceTotalsSchema = z.object({
  ...MinutesTotalsShape,
  /** Days to correct before closing the month: no clock-in, or an entry without exit. */
  anomalies: z.number(),
});

export const AttendanceDaySchema = z.object({
  date: z.string(),
  /** One of ATTENDANCE_DAY_STATUSES; clients tolerate values they do not know. */
  status: z.string(),
  ...MinutesTotalsShape,
  punches: z.array(
    z.object({ id: z.string(), time: z.string(), direction: z.string(), source: z.string() }),
  ),
});

export const AttendanceClosingSchema = z.object({
  id: z.string(),
  closedAt: z.string(),
  closedBy: z.string(),
  owedMinutes: z.number(),
  overtimeMinutes: z.number(),
});

/** A person's month: the days, the totals, whether it is closed, and the hour bank. */
export const StaffAttendanceMonthSchema = z.object({
  userId: z.string(),
  userName: z.string(),
  month: z.string(),
  recording: z.enum(CLOCK_RECORDINGS),
  /** Whether the person has a service timetable in force in the month. */
  scheduled: z.boolean(),
  days: z.array(AttendanceDaySchema),
  totals: AttendanceTotalsSchema,
  closing: AttendanceClosingSchema.nullable(),
  /** Minutes owed in the hour bank (negative: overtime credit, from which rest is taken). */
  hourBankBalance: z.number(),
});
export type StaffAttendanceMonth = z.infer<typeof StaffAttendanceMonthSchema>;

/** Everyone with a service timetable in the month, for the office. */
export const StaffAttendanceOverviewSchema = z.object({
  month: z.string(),
  people: z.array(
    z.object({
      userId: z.string(),
      userName: z.string(),
      totals: AttendanceTotalsSchema,
      closed: z.boolean(),
    }),
  ),
});
export type StaffAttendanceOverview = z.infer<typeof StaffAttendanceOverviewSchema>;

export const CloseStaffMonthSchema = z.object({ userId: idOf('user'), month: MonthSchema });
export type CloseStaffMonth = z.infer<typeof CloseStaffMonthSchema>;

export const StaffRestRequestSchema = z.object({
  id: z.string(),
  applicantId: z.string(),
  applicantName: z.string(),
  date: z.string(),
  minutes: z.number(),
  note: z.string().nullable(),
  /** One of REST_REQUEST_STATUSES. */
  status: z.string(),
  decidedAt: z.string().nullable(),
  decisionReason: z.string().nullable(),
  submittedAt: z.string(),
  cancellation: CancellationSchema,
});
export type StaffRestRequest = z.infer<typeof StaffRestRequestSchema>;

export const CreateStaffRestRequestSchema = z.object({
  date: DateSchema,
  minutes: z.number().int().min(1).max(1440),
  note: z.string().trim().min(1).max(500).optional(),
});
export type CreateStaffRestRequest = z.infer<typeof CreateStaffRestRequestSchema>;

export const DecideStaffRestRequestSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    reason: z.string().trim().min(2).max(1000).optional(),
  })
  .refine((d) => d.status !== 'rejected' || d.reason !== undefined, {
    message: 'a rejection needs its reason',
    path: ['reason'],
  });
export type DecideStaffRestRequest = z.infer<typeof DecideStaffRestRequestSchema>;
