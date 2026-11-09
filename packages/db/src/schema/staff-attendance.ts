import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { hourBankEntries } from './staff';
import { users } from './users';

/**
 * Presenze del personale (PERS-13). The values of the text columns are the vocabularies of
 * `packages/domain/src/staff-attendance.ts`: add at the end, never rename.
 */

/**
 * A block of a person's service timetable (orario di servizio), set by the DSGA: the morning shift
 * (turno) or an afternoon return (rientro) on a weekday, in force between two dates. A change is a
 * new block from a date; a wrong one is cancelled, never edited.
 */
export const staffSchedules = pgTable(
  'staff_schedules',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    weekday: smallint('weekday').notNull(),
    kind: text('kind').notNull(),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at').notNull(),
    validFrom: date('valid_from').notNull(),
    validTo: date('valid_to'),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_schedules', t),
    index('staff_schedules_user_idx').on(t.userId),
    check('staff_schedules_weekday_check', sql`${t.weekday} between 1 and 7`),
    check('staff_schedules_kind_check', sql`${t.kind} in ('shift', 'return')`),
    check('staff_schedules_times_check', sql`${t.endsAt} > ${t.startsAt}`),
    check(
      'staff_schedules_dates_check',
      sql`${t.validTo} is null or ${t.validTo} >= ${t.validFrom}`,
    ),
  ],
);

/**
 * The badge of a person for the reader: the code the reader writes in its file. One code to one
 * person at a time in a school; a badge handed back is cancelled, never deleted.
 */
export const staffBadges = pgTable(
  'staff_badges',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    code: text('code').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_badges', t),
    uniqueIndex('staff_badges_code_idx')
      .on(t.schoolId, t.code)
      .where(sql`${t.cancelledAt} is null`),
    check('staff_badges_code_check', sql`${t.code} ~ '^[0-9A-Za-z-]{1,32}$'`),
  ],
);

/**
 * A clock-in (timbratura): an entry or an exit at a local time of a day. From the paper sheet
 * transcribed by the office (`sheet`), the reader's file (`device`) or API (`api`), or a correction
 * by hand with its reason (`manual`). An act: a wrong one is cancelled with a reason, and the right
 * one recorded by hand; the same clock-in is never taken twice (imports are idempotent).
 */
export const staffClockIns = pgTable(
  'staff_clock_ins',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    time: time('time').notNull(),
    direction: text('direction').notNull(),
    source: text('source').notNull(),
    reason: text('reason'),
    note: text('note'),
    // The import (file or API call) it came with, for the trace.
    batchId: text('batch_id'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_clock_ins', t),
    index('staff_clock_ins_user_idx').on(t.userId, t.date),
    uniqueIndex('staff_clock_ins_once_idx')
      .on(t.schoolId, t.userId, t.date, t.time, t.direction)
      .where(sql`${t.cancelledAt} is null`),
    check('staff_clock_ins_direction_check', sql`${t.direction} in ('in', 'out')`),
    check('staff_clock_ins_source_check', sql`${t.source} in ('sheet', 'device', 'api', 'manual')`),
    check(
      'staff_clock_ins_reason_check',
      sql`(${t.source} = 'manual') = (${t.reason} is not null and length(btrim(${t.reason})) >= 3)`,
    ),
  ],
);

/**
 * The closing of a person's month (chiusura mensile): the totals of the month as computed then,
 * and the movements of the hour bank they gave (minutes owed, overtime credited). Once per person
 * and month; cancelled with its movements to close it again after a correction.
 */
export const staffAttendanceClosings = pgTable(
  'staff_attendance_closings',
  {
    ...tenantColumns(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    month: text('month').notNull(),
    expectedMinutes: integer('expected_minutes').notNull(),
    workedMinutes: integer('worked_minutes').notNull(),
    lateMinutes: integer('late_minutes').notNull(),
    owedMinutes: integer('owed_minutes').notNull(),
    overtimeMinutes: integer('overtime_minutes').notNull(),
    owedEntryId: text('owed_entry_id'),
    overtimeEntryId: text('overtime_entry_id'),
    closedBy: text('closed_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_attendance_closings', t),
    uniqueIndex('staff_attendance_closings_once_idx')
      .on(t.schoolId, t.userId, t.month)
      .where(sql`${t.cancelledAt} is null`),
    check('staff_attendance_closings_month_check', sql`${t.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
    check(
      'staff_attendance_closings_minutes_check',
      sql`${t.expectedMinutes} >= 0 and ${t.workedMinutes} >= 0 and ${t.lateMinutes} >= 0 and ${t.owedMinutes} >= 0 and ${t.overtimeMinutes} >= 0`,
    ),
    check(
      'staff_attendance_closings_entries_check',
      sql`(${t.owedMinutes} > 0) = (${t.owedEntryId} is not null) and (${t.overtimeMinutes} > 0) = (${t.overtimeEntryId} is not null)`,
    ),
    sameSchool(
      'staff_attendance_closings_owed_fk',
      { schoolId: t.schoolId, column: t.owedEntryId },
      hourBankEntries,
    ),
    sameSchool(
      'staff_attendance_closings_overtime_fk',
      { schoolId: t.schoolId, column: t.overtimeEntryId },
      hourBankEntries,
    ),
  ],
);

/**
 * A request of rest (riposo compensativo) from the personnel desk, taken from the overtime
 * credited in the hour bank: decided once by who decides the ATA requests (CONF-1), which writes
 * the minutes in the hour bank. Withdrawn by its applicant, by cancellation, while pending.
 */
export const staffRestRequests = pgTable(
  'staff_rest_requests',
  {
    ...tenantColumns(),
    applicantId: text('applicant_id')
      .notNull()
      .references(() => users.id),
    date: date('date').notNull(),
    minutes: smallint('minutes').notNull(),
    note: text('note'),
    status: text('status').notNull().default('pending'),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionReason: text('decision_reason'),
    hourBankEntryId: text('hour_bank_entry_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_rest_requests', t),
    index('staff_rest_requests_applicant_idx').on(t.applicantId),
    check('staff_rest_requests_minutes_check', sql`${t.minutes} between 1 and 1440`),
    check(
      'staff_rest_requests_status_check',
      sql`${t.status} in ('pending', 'approved', 'rejected')`,
    ),
    check(
      'staff_rest_requests_decision_check',
      sql`(${t.status} = 'pending' and ${t.decidedBy} is null and ${t.decidedAt} is null)
        or (${t.status} <> 'pending' and ${t.decidedBy} is not null and ${t.decidedAt} is not null)`,
    ),
    check(
      'staff_rest_requests_rejection_check',
      sql`${t.status} <> 'rejected' or (${t.decisionReason} is not null and btrim(${t.decisionReason}) <> '')`,
    ),
    check(
      'staff_rest_requests_hour_bank_check',
      sql`(${t.status} = 'approved') = (${t.hourBankEntryId} is not null)`,
    ),
    check(
      'staff_rest_requests_withdrawal_check',
      sql`${t.cancelledAt} is null or ${t.status} = 'pending'`,
    ),
    sameSchool(
      'staff_rest_requests_hour_bank_fk',
      { schoolId: t.schoolId, column: t.hourBankEntryId },
      hourBankEntries,
    ),
  ],
);
