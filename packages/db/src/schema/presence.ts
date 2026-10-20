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
