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
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { deliberations } from './deliberations';
import { adoptionKindEnum, adoptionStatusEnum, textbookFormatEnum } from './enums';
import { courses, schoolYears, subjects } from './structure';
import { users } from './users';

/**
 * A textbook for a class (year of use, level, section, course) and a subject: a new adoption or
 * a confirmation, proposed by the teachers and decided once by the teachers' board. Withdrawn
 * by cancellation before the decision.
 */
export const textbookAdoptions = pgTable(
  'textbook_adoptions',
  {
    ...tenantColumns(),
    // The school year the book is used in.
    schoolYearId: text('school_year_id').notNull(),
    level: smallint('level').notNull(),
    section: text('section').notNull(),
    courseId: text('course_id'),
    subjectId: text('subject_id').notNull(),
    kind: adoptionKindEnum('kind').notNull(),
    // Printed with digital content (tipo a), mixed (b) or digital only (c): it moves the cap.
    format: textbookFormatEnum('format').notNull().default('print_with_digital'),
    isbn: text('isbn').notNull(),
    title: text('title').notNull(),
    authors: text('authors').notNull(),
    publisher: text('publisher').notNull(),
    priceCents: integer('price_cents'),
    required: boolean('required').notNull().default(true),
    proposedBy: text('proposed_by')
      .notNull()
      .references(() => users.id),
    status: adoptionStatusEnum('status').notNull().default('proposed'),
    decidedOn: date('decided_on'),
    decisionReference: text('decision_reference'),
    // The deliberation of the teachers' board that decided it, when recorded in the register.
    decisionDeliberationId: text('decision_deliberation_id'),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_adoptions', t),
    index('textbook_adoptions_year_idx').on(t.schoolYearId, t.level, t.section),
    uniqueIndex('textbook_adoptions_unique')
      .on(t.schoolYearId, t.level, t.section, t.subjectId, t.isbn)
      .where(sql`${t.cancelledAt} is null and ${t.status} <> 'rejected'`),
    check('textbook_adoptions_level_check', sql`${t.level} between 1 and 5`),
    check('textbook_adoptions_isbn_check', sql`${t.isbn} ~ '^97[89][0-9]{10}$'`),
    check('textbook_adoptions_price_check', sql`${t.priceCents} is null or ${t.priceCents} >= 0`),
    check(
      'textbook_adoptions_decision_check',
      sql`(${t.status} = 'proposed' and ${t.decidedOn} is null) or (${t.status} <> 'proposed' and ${t.decidedOn} is not null and ${t.decisionReference} is not null and ${t.decidedBy} is not null)`,
    ),
    sameSchool(
      'textbook_adoptions_deliberation_fk',
      { schoolId: t.schoolId, column: t.decisionDeliberationId },
      deliberations,
    ),
    sameSchool(
      'textbook_adoptions_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'textbook_adoptions_course_fk',
      { schoolId: t.schoolId, column: t.courseId },
      courses,
    ),
    sameSchool(
      'textbook_adoptions_subject_fk',
      { schoolId: t.schoolId, column: t.subjectId },
      subjects,
    ),
  ],
);

/**
 * The motivated deliberation of the teachers' board that lets the books of a year of course
 * (and course of study, or every one when `course_id` is null) go over the spending cap, within
 * the tolerance the school set (DM 781/2013). Recorded by the presidenza, annulled with a reason.
 */
export const textbookCapMotivations = pgTable(
  'textbook_cap_motivations',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    level: smallint('level').notNull(),
    courseId: text('course_id'),
    motivation: text('motivation').notNull(),
    reference: text('reference').notNull(),
    deliberationId: text('deliberation_id'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_cap_motivations', t),
    uniqueIndex('textbook_cap_motivations_unique')
      .on(t.schoolId, t.schoolYearId, t.level, sql`coalesce(${t.courseId}, '')`)
      .where(sql`${t.cancelledAt} is null`),
    check('textbook_cap_motivations_level_check', sql`${t.level} between 1 and 5`),
    sameSchool(
      'textbook_cap_motivations_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'textbook_cap_motivations_course_fk',
      { schoolId: t.schoolId, column: t.courseId },
      courses,
    ),
    sameSchool(
      'textbook_cap_motivations_deliberation_fk',
      { schoolId: t.schoolId, column: t.deliberationId },
      deliberations,
    ),
  ],
);
