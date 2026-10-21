import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { lessonTagEnum } from './enums';
import { students } from './people';
import { classGroups, schoolYears } from './structure';
import { users } from './users';

/**
 * Hours of PCTO (percorsi per le competenze trasversali e per l'orientamento) of one student: the
 * activity, its dates, the tutor, the hours (stored as minutes). An act: cancelled, never edited.
 */
export const pctoActivities = pgTable(
  'pcto_activities',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    activity: text('activity').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    minutes: integer('minutes').notNull(),
    tutorName: text('tutor_name').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('pcto_activities', t),
    index('pcto_activities_student_idx').on(t.studentId),
    check('pcto_activities_dates_check', sql`${t.startsOn} <= ${t.endsOn}`),
    check('pcto_activities_minutes_check', sql`${t.minutes} > 0`),
    check(
      'pcto_activities_text_check',
      sql`btrim(${t.activity}) <> '' and btrim(${t.tutorName}) <> ''`,
    ),
    sameSchool(
      'pcto_activities_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'pcto_activities_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * An activity of a whole class outside the timetable that counts towards a yearly requirement:
 * orientation in years I and II (DM 328/2022, extracurricular modules allowed there). An act:
 * cancelled, never deleted.
 */
export const extracurricularActivities = pgTable(
  'extracurricular_activities',
  {
    ...tenantColumns(),
    classGroupId: text('class_group_id').notNull(),
    tag: lessonTagEnum('tag').notNull(),
    date: date('date').notNull(),
    minutes: smallint('minutes').notNull(),
    description: text('description').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('extracurricular_activities', t),
    index('extracurricular_activities_class_idx').on(t.classGroupId),
    check(
      'extracurricular_activities_minutes_check',
      sql`${t.minutes} > 0 and ${t.minutes} <= 600`,
    ),
    check('extracurricular_activities_description_check', sql`btrim(${t.description}) <> ''`),
    sameSchool(
      'extracurricular_activities_class_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);
