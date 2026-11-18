import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { bodyKindEnum, bodyMemberRoleEnum, electoralCategoryEnum } from './enums';
import { students } from './people';
import { classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A collegial body for a school year: a class council (one per class), the teachers' board, a
 * department, the school council, its executive board, the guarantee body, a committee.
 */
export const collegialBodies = pgTable(
  'collegial_bodies',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: bodyKindEnum('kind').notNull(),
    name: text('name').notNull(),
    classGroupId: text('class_group_id'),
    // The student of a GLO (working group for inclusion), and only of a GLO.
    studentId: text('student_id'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('collegial_bodies', t),
    uniqueIndex('collegial_bodies_class_unique')
      .on(t.classGroupId)
      .where(sql`${t.classGroupId} is not null and ${t.cancelledAt} is null`),
    check(
      'collegial_bodies_class_check',
      sql`(${t.kind} = 'class_council') = (${t.classGroupId} is not null)`,
    ),
    check('collegial_bodies_name_check', sql`btrim(${t.name}) <> ''`),
    // Text comparison: the enum value is added in the same migration.
    check(
      'collegial_bodies_student_check',
      sql`(${t.kind}::text = 'glo') = (${t.studentId} is not null)`,
    ),
    uniqueIndex('collegial_bodies_student_unique')
      .on(t.schoolYearId, t.studentId)
      .where(sql`${t.studentId} is not null and ${t.cancelledAt} is null`),
    sameSchool(
      'collegial_bodies_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'collegial_bodies_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'collegial_bodies_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/**
 * A member named for a body (chair, secretary, members of a department or of the school
 * council). The teachers of a class and its elected representatives are members of its council
 * without a row. Removed by cancellation.
 */
export const bodyMembers = pgTable(
  'body_members',
  {
    ...tenantColumns(),
    bodyId: text('body_id').notNull(),
    userId: text('user_id').references(() => users.id),
    displayName: text('display_name').notNull(),
    // What a member without an account is there as (PLAN-5): «Specialista ASL», «Esperto esterno».
    qualification: text('qualification'),
    role: bodyMemberRoleEnum('role').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('body_members', t),
    index('body_members_body_idx').on(t.bodyId),
    check(
      'body_members_qualification_check',
      sql`${t.qualification} is null or btrim(${t.qualification}) <> ''`,
    ),
    check('body_members_dates_check', sql`${t.endsOn} is null or ${t.endsOn} >= ${t.startsOn}`),
    sameSchool('body_members_body_fk', { schoolId: t.schoolId, column: t.bodyId }, collegialBodies),
  ],
);

/** A meeting convened with notice (or urgently, with a reason). Cancelled, never deleted. */
export const bodyMeetings = pgTable(
  'body_meetings',
  {
    ...tenantColumns(),
    bodyId: text('body_id').notNull(),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    place: text('place').notNull(),
    onlineUrl: text('online_url'),
    urgentReason: text('urgent_reason'),
    convenedBy: text('convened_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('body_meetings', t),
    index('body_meetings_body_idx').on(t.bodyId),
    sameSchool(
      'body_meetings_body_fk',
      { schoolId: t.schoolId, column: t.bodyId },
      collegialBodies,
    ),
  ],
);

/** An item of the agenda (ordine del giorno), in order. */
export const agendaItems = pgTable(
  'agenda_items',
  {
    ...tenantColumns(),
    meetingId: text('meeting_id').notNull(),
    position: smallint('position').notNull(),
    title: text('title').notNull(),
  },
  (t) => [
    tenantKey('agenda_items', t),
    unique('agenda_items_position_unique').on(t.meetingId, t.position),
    check('agenda_items_title_check', sql`btrim(${t.title}) <> ''`),
    sameSchool(
      'agenda_items_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
  ],
);

/**
 * Who was convened (taken when convening) and whether they were there. Recorded at the meeting,
 * frozen once the minutes are approved.
 */
export const meetingAttendance = pgTable(
  'meeting_attendance',
  {
    ...tenantColumns(),
    meetingId: text('meeting_id').notNull(),
    userId: text('user_id').references(() => users.id),
    displayName: text('display_name').notNull(),
    // Taken from the member when convening, like the name (PLAN-5).
    qualification: text('qualification'),
    role: bodyMemberRoleEnum('role').notNull(),
    present: boolean('present'),
    justified: boolean('justified').notNull().default(false),
    /** A present member who leaves during the meeting: absent from this item onwards (DEL-2). */
    leftBeforeAgendaItemId: text('left_before_agenda_item_id'),
    /** A present member who arrives during the meeting: present from this item onwards. */
    arrivedAtAgendaItemId: text('arrived_at_agenda_item_id'),
    recordedBy: text('recorded_by').references(() => users.id),
    recordedAt: timestamp('recorded_at', { withTimezone: true }),
    // How it was taken (HYB-7): 'register' by the secretary, 'self' by the member with a tap,
    // 'sheet' by the secretary from the signed attendance sheet; null = not yet (or before HYB-7).
    source: text('source'),
  },
  (t) => [
    tenantKey('meeting_attendance', t),
    unique('meeting_attendance_school_meeting_id_unique').on(t.schoolId, t.meetingId, t.id),
    index('meeting_attendance_meeting_idx').on(t.meetingId),
    check('meeting_attendance_justified_check', sql`not ${t.justified} or ${t.present} = false`),
    check(
      'meeting_attendance_movement_check',
      sql`${t.present} or (${t.leftBeforeAgendaItemId} is null and ${t.arrivedAtAgendaItemId} is null)`,
    ),
    sameSchool(
      'meeting_attendance_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
    sameSchool(
      'meeting_attendance_left_item_fk',
      { schoolId: t.schoolId, column: t.leftBeforeAgendaItemId },
      agendaItems,
    ),
    sameSchool(
      'meeting_attendance_arrived_item_fk',
      { schoolId: t.schoolId, column: t.arrivedAtAgendaItemId },
      agendaItems,
    ),
  ],
);

/** The minutes of a meeting, in versions; approved once, then no more versions. */
export const meetingMinutes = pgTable(
  'meeting_minutes',
  {
    ...tenantColumns(),
    meetingId: text('meeting_id').notNull(),
    version: smallint('version').notNull(),
    body: text('body').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by').references(() => users.id),
  },
  (t) => [
    tenantKey('meeting_minutes', t),
    unique('meeting_minutes_version_unique').on(t.meetingId, t.version),
    uniqueIndex('meeting_minutes_approved_unique')
      .on(t.meetingId)
      .where(sql`${t.approvedAt} is not null`),
    check('meeting_minutes_body_check', sql`btrim(${t.body}) <> ''`),
    sameSchool(
      'meeting_minutes_meeting_fk',
      { schoolId: t.schoolId, column: t.meetingId },
      bodyMeetings,
    ),
  ],
);

/** The results of an election of representatives (no online voting: only the results). */
export const elections = pgTable(
  'elections',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    bodyKind: bodyKindEnum('body_kind').notNull(),
    classGroupId: text('class_group_id'),
    category: electoralCategoryEnum('category').notNull(),
    seats: smallint('seats').notNull(),
    heldOn: date('held_on').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('elections', t),
    check('elections_seats_check', sql`${t.seats} between 1 and 30`),
    check(
      'elections_class_check',
      sql`(${t.bodyKind} = 'class_council') = (${t.classGroupId} is not null)`,
    ),
    sameSchool(
      'elections_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'elections_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/** A candidate with the votes and whether elected (a student, a parent with an account, or a name). */
export const electionCandidates = pgTable(
  'election_candidates',
  {
    ...tenantColumns(),
    electionId: text('election_id').notNull(),
    displayName: text('display_name').notNull(),
    studentId: text('student_id'),
    userId: text('user_id').references(() => users.id),
    votes: integer('votes').notNull(),
    elected: boolean('elected').notNull(),
  },
  (t) => [
    tenantKey('election_candidates', t),
    index('election_candidates_election_idx').on(t.electionId),
    check('election_candidates_votes_check', sql`${t.votes} >= 0`),
    sameSchool(
      'election_candidates_election_fk',
      { schoolId: t.schoolId, column: t.electionId },
      elections,
    ),
    sameSchool(
      'election_candidates_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
