import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { calendarClosureKindEnum } from './enums';
import { campuses, classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * A day or a range of days without lessons, entered by the school: a local holiday, vacations of
 * the regional calendar, a closure, a suspension; for the whole school, one campus or one class.
 * National holidays are computed by the domain, never stored. An act: cancelled, never deleted.
 */
export const calendarClosures = pgTable(
  'calendar_closures',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: calendarClosureKindEnum('kind').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    campusId: text('campus_id'),
    classGroupId: text('class_group_id'),
    description: text('description').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('calendar_closures', t),
    index('calendar_closures_year_idx').on(t.schoolYearId),
    check('calendar_closures_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check('calendar_closures_scope_check', sql`${t.campusId} is null or ${t.classGroupId} is null`),
    check('calendar_closures_description_check', sql`btrim(${t.description}) <> ''`),
    sameSchool(
      'calendar_closures_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'calendar_closures_campus_fk',
      { schoolId: t.schoolId, column: t.campusId },
      campuses,
    ),
    sameSchool(
      'calendar_closures_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/**
 * An extra lesson day: a day that is not a lesson weekday but has lessons (a recovery Saturday),
 * for the whole school, a campus or a class. Its timetable is a dated one (entries valid that
 * day). An act: cancelled, never deleted.
 */
export const calendarExtraDays = pgTable(
  'calendar_extra_days',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    date: date('date').notNull(),
    campusId: text('campus_id'),
    classGroupId: text('class_group_id'),
    description: text('description').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('calendar_extra_days', t),
    index('calendar_extra_days_year_idx').on(t.schoolYearId),
    check(
      'calendar_extra_days_scope_check',
      sql`${t.campusId} is null or ${t.classGroupId} is null`,
    ),
    check('calendar_extra_days_description_check', sql`btrim(${t.description}) <> ''`),
    sameSchool(
      'calendar_extra_days_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'calendar_extra_days_campus_fk',
      { schoolId: t.schoolId, column: t.campusId },
      campuses,
    ),
    sameSchool(
      'calendar_extra_days_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);
