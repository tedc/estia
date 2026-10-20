import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { students } from './people';
import { classGroups, periods, subjects } from './structure';
import { users } from './users';

/**
 * The scrutinio of a class for a period. Open while the council works; closing it is the act:
 * after `closed_at` nothing in it can change (triggers in migration 0018).
 */
export const scrutinies = pgTable(
  'scrutinies',
  {
    ...tenantColumns(),
    periodId: text('period_id').notNull(),
    classGroupId: text('class_group_id').notNull(),
    // The last period of the year: final scrutinio, where the school credit is assigned.
    isFinal: boolean('is_final').notNull(),
    openedBy: text('opened_by')
      .notNull()
      .references(() => users.id),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: text('closed_by').references(() => users.id),
  },
  (t) => [
    tenantKey('scrutinies', t),
    unique('scrutinies_period_class_unique').on(t.schoolId, t.periodId, t.classGroupId),
    sameSchool('scrutinies_period_fk', { schoolId: t.schoolId, column: t.periodId }, periods),
    sameSchool(
      'scrutinies_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/** A student's grade in a subject: the computed average, and the proposal the teacher confirms. */
export const scrutinyGrades = pgTable(
  'scrutiny_grades',
  {
    schoolId: tenantColumns().schoolId,
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    subjectId: text('subject_id').notNull(),
    // Weighted average of the period's grades when the scrutinio was opened; null = no grades.
    average: numeric('average', { precision: 4, scale: 2 }),
    proposedGrade: smallint('proposed_grade'),
    updatedBy: text('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.scrutinyId, t.studentId, t.subjectId] }),
    check(
      'scrutiny_grades_grade_check',
      sql`${t.proposedGrade} is null or ${t.proposedGrade} between 1 and 10`,
    ),
    sameSchool(
      'scrutiny_grades_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'scrutiny_grades_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'scrutiny_grades_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/** Per student: behaviour grade decided by the council; final average and credit at closing. */
export const scrutinyStudents = pgTable(
  'scrutiny_students',
  {
    schoolId: tenantColumns().schoolId,
    scrutinyId: text('scrutiny_id').notNull(),
    studentId: text('student_id').notNull(),
    behaviourGrade: smallint('behaviour_grade'),
    finalAverage: numeric('final_average', { precision: 4, scale: 2 }),
    credit: smallint('credit'),
    updatedBy: text('updated_by').references(() => users.id),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.scrutinyId, t.studentId] }),
    check(
      'scrutiny_students_behaviour_check',
      sql`${t.behaviourGrade} is null or ${t.behaviourGrade} between 1 and 10`,
    ),
    check(
      'scrutiny_students_credit_check',
      sql`${t.credit} is null or ${t.credit} between 7 and 15`,
    ),
    sameSchool(
      'scrutiny_students_scrutiny_fk',
      { schoolId: t.schoolId, column: t.scrutinyId },
      scrutinies,
    ),
    sameSchool(
      'scrutiny_students_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
  ],
);
