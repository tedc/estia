import { sql } from 'drizzle-orm';
import { check, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { tenantColumns, tenantKey } from './columns';
import { users } from './users';

/**
 * A report of an accessibility barrier (A11Y-16, Legge 4/2004): from the public form, by anyone,
 * signed in or not. The school answers within 30 days; the answer is written once, with who wrote
 * it and when, and the report is never deleted. The contact is optional: an anonymous report is
 * still a report. Every report and answer is a row of `audit_log`.
 */
export const accessibilityReports = pgTable(
  'accessibility_reports',
  {
    ...tenantColumns(),
    body: text('body').notNull(),
    contactEmail: text('contact_email'),
    /** The address where the barrier was found, a path of the register. */
    page: text('page'),
    answer: text('answer'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    answeredBy: text('answered_by').references(() => users.id),
  },
  (t) => [
    tenantKey('accessibility_reports', t),
    check('accessibility_reports_body_check', sql`length(${t.body}) between 1 and 4000`),
    check(
      'accessibility_reports_answer_check',
      sql`(${t.answer} is null and ${t.answeredAt} is null and ${t.answeredBy} is null) or (${t.answer} is not null and length(${t.answer}) between 1 and 4000 and ${t.answeredAt} is not null and ${t.answeredBy} is not null)`,
    ),
  ],
);
