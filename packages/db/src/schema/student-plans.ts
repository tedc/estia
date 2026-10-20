import { sql } from 'drizzle-orm';
import { check, index, jsonb, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { studentPlanKindEnum } from './enums';
import { students } from './people';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A version of a student's PEI or PDP. Health-related, restricted data (GDPR art. 9): every
 * read is audited. Versions are never overwritten: a change is a new row with the next number,
 * and the application role has no UPDATE or DELETE here.
 */
export const studentPlans = pgTable(
  'student_plans',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    kind: studentPlanKindEnum('kind').notNull(),
    version: smallint('version').notNull(),
    // { [sectionKey]: { text } }, keys from packages/domain/src/student-plans.ts.
    sections: jsonb('sections').notNull(),
    // [{ kind: compensatory | dispensatory, text, subjectId | null }]: the compact list the class
    // teachers see (packages/domain/src/student-plans.ts › PlanMeasure). Versions before it: [].
    measures: jsonb('measures').notNull().default([]),
    authorId: text('author_id')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('student_plans', t),
    unique('student_plans_version_unique').on(
      t.schoolId,
      t.studentId,
      t.schoolYearId,
      t.kind,
      t.version,
    ),
    index('student_plans_student_idx').on(t.studentId),
    check('student_plans_version_check', sql`${t.version} > 0`),
    check('student_plans_measures_check', sql`jsonb_typeof(${t.measures}) = 'array'`),
    sameSchool('student_plans_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool(
      'student_plans_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);
