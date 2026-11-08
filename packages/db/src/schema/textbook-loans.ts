import { sql } from 'drizzle-orm';
import {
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
import {
  textbookAidKindEnum,
  textbookCopyConditionEnum,
  textbookLoanRequestStatusEnum,
} from './enums';
import { students } from './people';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A copy of a book the school lends (comodato d'uso), with its inventory number and its state:
 * the state changes at every return (the loan keeps the state it went out and came back in).
 * Taken out of the stock by cancellation, with the reason; never deleted.
 */
export const textbookCopies = pgTable(
  'textbook_copies',
  {
    ...tenantColumns(),
    isbn: text('isbn').notNull(),
    title: text('title').notNull(),
    inventoryNumber: text('inventory_number').notNull(),
    condition: textbookCopyConditionEnum('condition').notNull().default('good'),
    notes: text('notes'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_copies', t),
    uniqueIndex('textbook_copies_inventory_unique')
      .on(t.schoolId, t.inventoryNumber)
      .where(sql`${t.cancelledAt} is null`),
    index('textbook_copies_isbn_idx').on(t.schoolId, t.isbn),
    check('textbook_copies_isbn_check', sql`${t.isbn} ~ '^97[89][0-9]{10}$'`),
    check('textbook_copies_inventory_check', sql`btrim(${t.inventoryNumber}) <> ''`),
  ],
);

/**
 * A request for the books on loan for a student and a school year, by a guardian, the student
 * of age or the office (on paper): with what the school's criteria rank on (ISEE, children in the
 * household). Submitted, then granted or refused once; withdrawn by cancellation.
 */
export const textbookLoanRequests = pgTable(
  'textbook_loan_requests',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    iseeCents: integer('isee_cents'),
    dependentChildren: smallint('dependent_children'),
    notes: text('notes'),
    submittedBy: text('submitted_by')
      .notNull()
      .references(() => users.id),
    status: textbookLoanRequestStatusEnum('status').notNull().default('submitted'),
    decisionNote: text('decision_note'),
    decidedBy: text('decided_by').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_loan_requests', t),
    uniqueIndex('textbook_loan_requests_unique')
      .on(t.schoolId, t.studentId, t.schoolYearId)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'textbook_loan_requests_values_check',
      sql`(${t.iseeCents} is null or ${t.iseeCents} >= 0) and (${t.dependentChildren} is null or ${t.dependentChildren} >= 0)`,
    ),
    check(
      'textbook_loan_requests_decision_check',
      sql`(${t.status} = 'submitted' and ${t.decidedAt} is null) or (${t.status} <> 'submitted' and ${t.decidedAt} is not null and ${t.decidedBy} is not null)`,
    ),
    sameSchool(
      'textbook_loan_requests_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'textbook_loan_requests_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/**
 * A copy handed to a student, with the state it went out in and the day it is due back; the
 * return is written once, with the state it came back in. A loan recorded by mistake is
 * cancelled, with the reason.
 */
export const textbookLoans = pgTable(
  'textbook_loans',
  {
    ...tenantColumns(),
    copyId: text('copy_id').notNull(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    requestId: text('request_id'),
    deliveredOn: date('delivered_on').notNull(),
    conditionOut: textbookCopyConditionEnum('condition_out').notNull(),
    dueOn: date('due_on').notNull(),
    deliveredBy: text('delivered_by')
      .notNull()
      .references(() => users.id),
    returnedOn: date('returned_on'),
    conditionIn: textbookCopyConditionEnum('condition_in'),
    returnNotes: text('return_notes'),
    returnedRecordedBy: text('returned_recorded_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_loans', t),
    // A copy is out on one loan at a time.
    uniqueIndex('textbook_loans_open_unique')
      .on(t.schoolId, t.copyId)
      .where(sql`${t.returnedOn} is null and ${t.cancelledAt} is null`),
    index('textbook_loans_student_idx').on(t.schoolId, t.studentId),
    check('textbook_loans_due_check', sql`${t.dueOn} >= ${t.deliveredOn}`),
    check(
      'textbook_loans_return_check',
      sql`(${t.returnedOn} is null and ${t.conditionIn} is null and ${t.returnedRecordedBy} is null) or (${t.returnedOn} >= ${t.deliveredOn} and ${t.conditionIn} is not null and ${t.returnedRecordedBy} is not null)`,
    ),
    sameSchool(
      'textbook_loans_copy_fk',
      { schoolId: t.schoolId, column: t.copyId },
      textbookCopies,
    ),
    sameSchool(
      'textbook_loans_student_fk',
      { schoolId: t.schoolId, column: t.studentId },
      students,
    ),
    sameSchool(
      'textbook_loans_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'textbook_loans_request_fk',
      { schoolId: t.schoolId, column: t.requestId },
      textbookLoanRequests,
    ),
  ],
);

/**
 * A contribution or a book voucher received for a student in a school year (from the Comune,
 * the Regione, the school): only appended, cancelled with the reason if recorded by mistake.
 */
export const textbookAids = pgTable(
  'textbook_aids',
  {
    ...tenantColumns(),
    studentId: text('student_id').notNull(),
    schoolYearId: text('school_year_id').notNull(),
    kind: textbookAidKindEnum('kind').notNull(),
    amountCents: integer('amount_cents').notNull(),
    source: text('source').notNull(),
    receivedOn: date('received_on').notNull(),
    reference: text('reference'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('textbook_aids', t),
    index('textbook_aids_student_idx').on(t.schoolId, t.studentId),
    check('textbook_aids_amount_check', sql`${t.amountCents} > 0`),
    check('textbook_aids_source_check', sql`btrim(${t.source}) <> ''`),
    sameSchool('textbook_aids_student_fk', { schoolId: t.schoolId, column: t.studentId }, students),
    sameSchool(
      'textbook_aids_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);
