import type { ConnectionColumnMapping, ConnectionComparison } from '@registro/domain';
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { bodyMeetings, meetingAttendance } from './bodies';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { users } from './users';

/** Separate evidence: never an attendance record, nor a source of quorum or minutes. */
export const meetingConnectionReports = pgTable(
  'meeting_connection_reports',
  {
    ...tenantColumns(),
    meetingId: text('meeting_id').notNull(),
    provider: text('provider').$type<'google_meet' | 'microsoft_teams' | 'other'>().notNull(),
    fileName: text('file_name').notNull(),
    sha256: text('sha256').notNull(),
    fingerprint: text('fingerprint').notNull(),
    mapping: jsonb('mapping').$type<ConnectionColumnMapping>().notNull(),
    comparisonSnapshot: jsonb('comparison_snapshot')
      .$type<Pick<ConnectionComparison, 'attendanceId' | 'connection'>[]>()
      .notNull()
      .default([]),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('meeting_connection_reports', t),
    unique('meeting_connection_reports_school_meeting_id_unique').on(t.schoolId, t.meetingId, t.id),
    uniqueIndex('meeting_connection_reports_active_unique')
      .on(t.schoolId, t.meetingId, t.fingerprint)
      .where(sql`${t.cancelledAt} is null`),
    index('meeting_connection_reports_meeting_idx').on(t.meetingId, t.createdAt, t.id),
    check(
      'meeting_connection_reports_provider_check',
      sql`${t.provider} in ('google_meet', 'microsoft_teams', 'other')`,
    ),
    check(
      'meeting_connection_reports_filename_check',
      sql`length(btrim(${t.fileName})) between 1 and 200`,
    ),
    check(
      'meeting_connection_reports_hash_check',
      sql`${t.sha256} ~ '^[0-9a-f]{64}$' and ${t.fingerprint} ~ '^[0-9a-f]{64}$'`,
    ),
    sameSchool(
      'meeting_connection_reports_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
  ],
);

/** Normalized rows and their import-time matches are immutable, including unmatched rows. */
export const meetingConnectionEntries = pgTable(
  'meeting_connection_entries',
  {
    ...tenantColumns(),
    reportId: text('report_id').notNull(),
    meetingId: text('meeting_id').notNull(),
    attendanceId: text('attendance_id'),
    rowNumber: integer('row_number').notNull(),
    email: text('email'),
    displayName: text('display_name'),
    firstJoinedAt: timestamp('first_joined_at', { withTimezone: true, mode: 'string' }),
    lastLeftAt: timestamp('last_left_at', { withTimezone: true, mode: 'string' }),
    durationSeconds: bigint('duration_seconds', { mode: 'number' }),
    match: text('match').$type<'matched' | 'unmatched' | 'missing_email' | 'ambiguous'>().notNull(),
    duplicate: boolean('duplicate').notNull(),
  },
  (t) => [
    tenantKey('meeting_connection_entries', t),
    unique('meeting_connection_entries_report_row_unique').on(t.reportId, t.rowNumber),
    check('meeting_connection_entries_row_check', sql`${t.rowNumber} > 0`),
    check(
      'meeting_connection_entries_duration_check',
      sql`${t.durationSeconds} is null or ${t.durationSeconds} >= 0`,
    ),
    check(
      'meeting_connection_entries_times_check',
      sql`${t.firstJoinedAt} is null or ${t.lastLeftAt} is null or ${t.lastLeftAt} >= ${t.firstJoinedAt}`,
    ),
    check(
      'meeting_connection_entries_match_check',
      sql`${t.match} in ('matched', 'unmatched', 'missing_email', 'ambiguous') and ((${t.match} = 'matched') = (${t.attendanceId} is not null))`,
    ),
    sameSchool(
      'meeting_connection_entries_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
    foreignKey({
      name: 'meeting_connection_entries_report_fk',
      columns: [t.schoolId, t.meetingId, t.reportId],
      foreignColumns: [
        meetingConnectionReports.schoolId,
        meetingConnectionReports.meetingId,
        meetingConnectionReports.id,
      ],
    }),
    foreignKey({
      name: 'meeting_connection_entries_attendance_fk',
      columns: [t.schoolId, t.meetingId, t.attendanceId],
      foreignColumns: [
        meetingAttendance.schoolId,
        meetingAttendance.meetingId,
        meetingAttendance.id,
      ],
    }),
  ],
);
