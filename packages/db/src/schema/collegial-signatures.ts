import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { meetingMinutes } from './bodies';
import {
  paperRecordColumns,
  sameSchool,
  standingRecordIndex,
  tenantColumns,
  tenantKey,
} from './columns';
import { scrutinies, scrutinyMinutes } from './scrutiny';
import { users } from './users';

/**
 * Collegial acts between paper and register (HYB-7): the minutes of a meeting and of a
 * scrutinio, the tabellone of a scrutinio. Each is signed in the register (one row per
 * signature: who, in which role, when — `created_at`) or on paper (a paper record of HYB-1 made
 * by the office, with the date written on the sheet, cancelled with a reason). A signature in the
 * register is an act: written once, never changed nor deleted. Only SELECT and INSERT for the
 * application; the paper records also UPDATE their three cancellation columns.
 */

/** A signature of the approved minutes of a meeting: the chair and the secretary. */
export const meetingMinutesSignatures = pgTable(
  'meeting_minutes_signatures',
  {
    ...tenantColumns(),
    minutesId: text('minutes_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(),
  },
  (t) => [
    tenantKey('meeting_minutes_signatures', t),
    unique('meeting_minutes_signatures_user_unique').on(t.minutesId, t.userId),
    unique('meeting_minutes_signatures_role_unique').on(t.minutesId, t.role),
    check('meeting_minutes_signatures_role_check', sql`${t.role} in ('chair', 'secretary')`),
    sameSchool(
      'meeting_minutes_signatures_minutes_fk',
      { schoolId: t.schoolId, column: t.minutesId },
      meetingMinutes,
    ),
  ],
);

/** The minutes of a meeting signed on paper, recorded by the office. */
export const meetingMinutesPaperSignatures = pgTable(
  'meeting_minutes_paper_signatures',
  {
    ...tenantColumns(),
    minutesId: text('minutes_id').notNull(),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('meeting_minutes_paper_signatures', t),
    standingRecordIndex('meeting_minutes_paper_signatures_standing_unique', t, t.minutesId),
    sameSchool(
      'meeting_minutes_paper_signatures_minutes_fk',
      { schoolId: t.schoolId, column: t.minutesId },
      meetingMinutes,
    ),
  ],
);

/** A signature of the approved minutes of a scrutinio: the chair and the secretary. */
export const scrutinyMinutesSignatures = pgTable(
  'scrutiny_minutes_signatures',
  {
    ...tenantColumns(),
    minutesId: text('minutes_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(),
  },
  (t) => [
    tenantKey('scrutiny_minutes_signatures', t),
    unique('scrutiny_minutes_signatures_user_unique').on(t.minutesId, t.userId),
    unique('scrutiny_minutes_signatures_role_unique').on(t.minutesId, t.role),
    check('scrutiny_minutes_signatures_role_check', sql`${t.role} in ('chair', 'secretary')`),
    sameSchool(
      'scrutiny_minutes_signatures_minutes_fk',
      { schoolId: t.schoolId, column: t.minutesId },
      scrutinyMinutes,
    ),
  ],
);

/** The minutes of a scrutinio signed on paper, recorded by the office. */
export const scrutinyMinutesPaperSignatures = pgTable(
  'scrutiny_minutes_paper_signatures',
  {
    ...tenantColumns(),
    minutesId: text('minutes_id').notNull(),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('scrutiny_minutes_paper_signatures', t),
    standingRecordIndex('scrutiny_minutes_paper_signatures_standing_unique', t, t.minutesId),
    sameSchool(
      'scrutiny_minutes_paper_signatures_minutes_fk',
      { schoolId: t.schoolId, column: t.minutesId },
      scrutinyMinutes,
    ),
  ],
);

/**
 * A signature of the tabellone of a closed scrutinio: the chair, the secretary, and each teacher
 * of the council for themselves. One per person.
 */
export const scrutinyBoardSignatures = pgTable(
  'scrutiny_board_signatures',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    role: text('role').notNull(),
  },
  (t) => [
    tenantKey('scrutiny_board_signatures', t),
    index('scrutiny_board_signatures_scrutiny_idx').on(t.scrutinyId),
    unique('scrutiny_board_signatures_user_unique').on(t.scrutinyId, t.userId),
    check(
      'scrutiny_board_signatures_role_check',
      sql`${t.role} in ('chair', 'secretary', 'teacher')`,
    ),
    sameSchool(
      'scrutiny_board_signatures_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
  ],
);

/** The tabellone of a scrutinio signed on paper by the council, recorded by the office. */
export const scrutinyBoardPaperSignatures = pgTable(
  'scrutiny_board_paper_signatures',
  {
    ...tenantColumns(),
    scrutinyId: text('scrutiny_id').notNull(),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('scrutiny_board_paper_signatures', t),
    standingRecordIndex('scrutiny_board_paper_signatures_standing_unique', t, t.scrutinyId),
    sameSchool(
      'scrutiny_board_paper_signatures_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
  ],
);
