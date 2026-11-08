import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  standingRecordIndex,
  tenantColumns,
  tenantKey,
} from './columns';
import { consentForms } from './consents';
import { fieldTripKindEnum } from './enums';
import { students } from './people';
import { classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A field trip (uscita didattica, within a day and some hours) or a study trip of one or more
 * days (viaggio d'istruzione). Approved once by the presidenza; cancelled, never deleted.
 */
export const fieldTrips = pgTable(
  'field_trips',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: fieldTripKindEnum('kind').notNull(),
    title: text('title').notNull(),
    destination: text('destination').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    fromSlot: smallint('from_slot'),
    toSlot: smallint('to_slot'),
    organiserId: text('organiser_id')
      .notNull()
      .references(() => users.id),
    // The authorisation asked to the families (packages/db/src/schema/consents.ts).
    consentFormId: text('consent_form_id'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('field_trips', t),
    index('field_trips_year_idx').on(t.schoolYearId),
    check('field_trips_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'field_trips_slots_check',
      sql`(${t.fromSlot} is null and ${t.toSlot} is null) or (${t.fromSlot} is not null and ${t.toSlot} is not null and ${t.fromSlot} <= ${t.toSlot} and ${t.startsOn} = ${t.endsOn})`,
    ),
    check('field_trips_approval_check', sql`(${t.approvedAt} is null) = (${t.approvedBy} is null)`),
    check('field_trips_text_check', sql`btrim(${t.title}) <> '' and btrim(${t.destination}) <> ''`),
    sameSchool(
      'field_trips_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'field_trips_consent_form_fk',
      { schoolId: t.schoolId, column: t.consentFormId },
      consentForms,
    ),
  ],
);

/** The classes a trip is for: their hours are not signed while it lasts. */
export const fieldTripClasses = pgTable(
  'field_trip_classes',
  {
    schoolId: tenantColumns().schoolId,
    tripId: text('trip_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.classGroupId] }),
    index('field_trip_classes_class_idx').on(t.classGroupId),
    sameSchool(
      'field_trip_classes_trip_fk',
      { schoolId: t.schoolId, column: t.tripId },
      fieldTrips,
    ),
    sameSchool(
      'field_trip_classes_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/** A student who goes: out of class but present while the trip lasts. Withdrawn by cancellation. */
export const tripParticipants = pgTable(
  'trip_participants',
  {
    ...tenantColumns(),
    tripId: text('trip_id').notNull(),
    studentId: text('student_id').notNull(),
    addedBy: text('added_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('trip_participants', t),
    uniqueIndex('trip_participants_unique')
      .on(t.tripId, t.studentId)
      .where(sql`${t.cancelledAt} is null`),
    index('trip_participants_student_idx').on(t.studentId),
    sameSchool('trip_participants_trip_fk', { schoolId: t.schoolId, column: t.tripId }, fieldTrips),
    sameSchool(
      'trip_participants_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);

/** An accompanying teacher (accompagnatore). Withdrawn by cancellation. */
export const tripCompanions = pgTable(
  'trip_companions',
  {
    ...tenantColumns(),
    tripId: text('trip_id').notNull(),
    teacherId: text('teacher_id')
      .notNull()
      .references(() => users.id),
    addedBy: text('added_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('trip_companions', t),
    uniqueIndex('trip_companions_unique')
      .on(t.tripId, t.teacherId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool('trip_companions_trip_fk', { schoolId: t.schoolId, column: t.tripId }, fieldTrips),
  ],
);

/**
 * Hours an accompanying teacher worked on a trip outside their timetable (the compensation is
 * decided elsewhere): per companion and day, recorded by the teacher or the presidenza. An act:
 * cancelled, never edited.
 */
export const tripCompanionHours = pgTable(
  'trip_companion_hours',
  {
    ...tenantColumns(),
    companionId: text('companion_id').notNull(),
    date: date('date').notNull(),
    minutes: smallint('minutes').notNull(),
    note: text('note'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('trip_companion_hours', t),
    index('trip_companion_hours_companion_idx').on(t.companionId),
    check('trip_companion_hours_minutes_check', sql`${t.minutes} > 0 and ${t.minutes} <= 1440`),
    check('trip_companion_hours_note_check', sql`${t.note} is null or btrim(${t.note}) <> ''`),
    sameSchool(
      'trip_companion_hours_companion_fk',
      { schoolId: t.schoolId, column: t.companionId },
      tripCompanions,
    ),
  ],
);

/**
 * An accompanying teacher takes on the duty of supervision (HYB-2, C.M. 291/1992) with a tap in
 * the register: written by the teacher, withdrawn by cancellation before the approval. One
 * standing per companion.
 */
export const tripCompanionCommitments = pgTable(
  'trip_companion_commitments',
  {
    ...tenantColumns(),
    companionId: text('companion_id').notNull(),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('trip_companion_commitments', t),
    uniqueIndex('trip_companion_commitments_standing_unique')
      .on(t.schoolId, t.companionId)
      .where(sql`${t.cancelledAt} is null`),
    sameSchool(
      'trip_companion_commitments_companion_fk',
      { schoolId: t.schoolId, column: t.companionId },
      tripCompanions,
    ),
  ],
);

/**
 * The companion signed the sheet of the duty of supervision, and the office recorded it (HYB-2):
 * with the date written on the sheet. Cancelled with a reason, never deleted.
 */
export const tripCompanionPaperCommitments = pgTable(
  'trip_companion_paper_commitments',
  {
    ...tenantColumns(),
    companionId: text('companion_id').notNull(),
    signedOn: date('signed_on').notNull(),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('trip_companion_paper_commitments', t),
    standingRecordIndex('trip_companion_paper_commitments_standing_unique', t, t.companionId),
    sameSchool(
      'trip_companion_paper_commitments_companion_fk',
      { schoolId: t.schoolId, column: t.companionId },
      tripCompanions,
    ),
  ],
);
