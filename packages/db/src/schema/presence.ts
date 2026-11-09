import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import {
  exemptionKindEnum,
  outOfClassKindEnum,
  religionChoiceEnum,
  standingPermissionKindEnum,
} from './enums';
import { students } from './people';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A student out of the classroom for a school activity in some hours of a day (PCTO, orientation,
 * help desk…): present for the register and for the validity of the year, shown in the hour's
 * roll call, left out of the evacuation list of the room. An act: cancelled, never edited.
 */
export const outOfClassActivities = pgTable(
  'out_of_class_activities',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    date: date('date').notNull(),
    fromSlot: smallint('from_slot').notNull(),
    toSlot: smallint('to_slot').notNull(),
    kind: outOfClassKindEnum('kind').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('out_of_class_activities', t),
    index('out_of_class_activities_student_date_idx').on(t.studentId, t.date),
    check(
      'out_of_class_activities_slots_check',
      sql`${t.fromSlot} between 1 and 12 and ${t.toSlot} between ${t.fromSlot} and 12`,
    ),
    check(
      'out_of_class_activities_note_check',
      sql`${t.kind} <> 'other' or (${t.note} is not null and btrim(${t.note}) <> '')`,
    ),
    sameSchool(
      'out_of_class_activities_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * The choice about Catholic religion teaching for a school year (from the enrolment form): it
 * decides who is expected in the room during religion hours. Religious belief is special-category
 * data (GDPR art. 9): it is shown only as needed (in religion hours). One standing choice per
 * student and year; a correction cancels it and records a new one.
 */
export const religionChoices = pgTable(
  'religion_choices',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    choice: religionChoiceEnum('choice').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('religion_choices', t),
    uniqueIndex('religion_choices_standing_unique')
      .on(t.schoolId, t.studentId, t.schoolYearId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'religion_choices_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'religion_choices_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/** An exemption between two dates (e.g. from physical education practice): shown in the roll call. */
export const exemptions = pgTable(
  'exemptions',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    kind: exemptionKindEnum('kind').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('exemptions', t),
    index('exemptions_student_idx').on(t.studentId),
    check('exemptions_dates_check', sql`${t.startsOn} <= ${t.endsOn}`),
    check(
      'exemptions_note_check',
      sql`${t.kind} <> 'other' or (${t.note} is not null and btrim(${t.note}) <> '')`,
    ),
    sameSchool('exemptions_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
  ],
);

/**
 * A standing permission granted by the presidenza: leaving early (or entering late) at a fixed
 * clock time on given weekdays, e.g. for transport. It pre-fills the roll call; the events it
 * covers need no justification, and count as derogation when the presidenza says so.
 */
export const standingPermissions = pgTable(
  'standing_permissions',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    kind: standingPermissionKindEnum('kind').notNull(),
    // ISO weekdays, 1 = Monday.
    weekdays: smallint('weekdays').array().notNull(),
    clockTime: time('clock_time').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    reason: text('reason').notNull(),
    countsAsDerogation: boolean('counts_as_derogation').notNull().default(false),
    grantedBy: text('granted_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('standing_permissions', t),
    index('standing_permissions_student_idx').on(t.studentId),
    check('standing_permissions_dates_check', sql`${t.startsOn} <= ${t.endsOn}`),
    check(
      'standing_permissions_weekdays_check',
      sql`cardinality(${t.weekdays}) > 0 and ${t.weekdays} <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]`,
    ),
    check('standing_permissions_reason_check', sql`btrim(${t.reason}) <> ''`),
    sameSchool(
      'standing_permissions_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/**
 * How a request of the family is decided (HYB-5), once: `decision` ('granted', 'refused': the
 * REQUEST_DECISIONS of the domain), who and when, a note for the family. The application writes
 * these columns only while they are empty (the service updates `where decision is null`).
 */
function decisionColumns() {
  return {
    decision: text('decision'),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decisionNote: text('decision_note'),
  };
}

/**
 * Who asked and how (HYB-5): `requestedBy` is the guardian (or the student of age) who asked or
 * signed; `recordedBy` who entered it, the same person in the register, the school for a paper
 * form; `signedOn` the date written on the paper form, null in the register.
 */
function requestColumns() {
  return {
    requestedBy: text('requested_by')
      .notNull()
      .references(() => users.id),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    signedOn: date('signed_on'),
  };
}

/**
 * A standing permission asked by the family (HYB-5), in the register or on the paper form: the
 * presidenza grants it (a standing permission is made from it, `standingPermissionId`) or refuses
 * it with a reason. Withdrawn by cancellation, never deleted.
 */
export const standingPermissionRequests = pgTable(
  'standing_permission_requests',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    kind: standingPermissionKindEnum('kind').notNull(),
    // ISO weekdays, 1 = Monday.
    weekdays: smallint('weekdays').array().notNull(),
    clockTime: time('clock_time').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    reason: text('reason').notNull(),
    ...requestColumns(),
    ...decisionColumns(),
    standingPermissionId: text('standing_permission_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('standing_permission_requests', t),
    index('standing_permission_requests_student_idx').on(t.studentId),
    check('standing_permission_requests_dates_check', sql`${t.startsOn} <= ${t.endsOn}`),
    check(
      'standing_permission_requests_weekdays_check',
      sql`cardinality(${t.weekdays}) > 0 and ${t.weekdays} <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]`,
    ),
    check('standing_permission_requests_reason_check', sql`btrim(${t.reason}) <> ''`),
    check(
      'standing_permission_requests_decision_check',
      sql`(${t.decision} is null) = (${t.decidedBy} is null) and (${t.decision} is null) = (${t.decidedAt} is null)`,
    ),
    check(
      'standing_permission_requests_permission_check',
      sql`${t.standingPermissionId} is null or ${t.decision} = 'granted'`,
    ),
    sameSchool(
      'standing_permission_requests_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'standing_permission_requests_permission_fk',
      { schoolId: t.schoolId, column: t.standingPermissionId },
      standingPermissions,
    ),
  ],
);

/**
 * An early exit asked by the family for one day (HYB-5), in the register or on paper (the
 * libretto): the class teachers or the presidenza, as the school chose, accept or refuse it; the
 * early exit recorded under it cites it (`attendance_events.early_exit_request_id`).
 */
export const earlyExitRequests = pgTable(
  'early_exit_requests',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    date: date('date').notNull(),
    clockTime: time('clock_time').notNull(),
    // Why, if the family wants to say: never required.
    note: text('note'),
    ...requestColumns(),
    ...decisionColumns(),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('early_exit_requests', t),
    index('early_exit_requests_student_date_idx').on(t.studentId, t.date),
    check(
      'early_exit_requests_decision_check',
      sql`(${t.decision} is null) = (${t.decidedBy} is null) and (${t.decision} is null) = (${t.decidedAt} is null)`,
    ),
    sameSchool(
      'early_exit_requests_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
