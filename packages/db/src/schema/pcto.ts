import { sql } from 'drizzle-orm';
import { check, date, index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { schoolYears } from './structure';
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
