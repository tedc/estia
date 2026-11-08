import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A student's own monte ore for a school year (TT-2): a reduced timetable, the hours of religion
 * of a student who does not take it, an exemption. Set by the administration with the reason and
 * the act that decided it; the absence limit of the year is computed on the latest one not
 * cancelled. An act: never edited, a mistaken one is cancelled with a reason, a change is a new row.
 * `reason` is one of ANNUAL_MINUTES_REASONS of the domain (the school admits some of them).
 */
export const studentAnnualMinutes = pgTable(
  'student_annual_minutes',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    annualMinutes: integer('annual_minutes').notNull(),
    reason: text('reason').notNull(),
    // The act that decided it: «Delibera del consiglio di classe n. 3 del 10/10/2026», the PEI.
    reference: text('reference'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('student_annual_minutes', t),
    index('student_annual_minutes_student_idx').on(t.studentId, t.schoolYearId),
    check('student_annual_minutes_minutes_check', sql`${t.annualMinutes} > 0`),
    check('student_annual_minutes_reason_check', sql`length(${t.reason}) between 1 and 40`),
    check(
      'student_annual_minutes_reference_check',
      sql`${t.reference} is null or length(${t.reference}) <= 300`,
    ),
    sameSchool(
      'student_annual_minutes_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'student_annual_minutes_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);
