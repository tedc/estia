import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import {
  appointmentStatusEnum,
  compensationBasisEnum,
  mofFundKindEnum,
  staffAssignmentKindEnum,
} from './enums';
import { staffAssignments } from './organization';
import { protocolEntries } from './protocol';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * An allocation of the accessory compensation fund (MOF) of a school year, in gross cents for
 * the employee (lordo dipendente), as notified by the Ministry. Its amount is never edited: it
 * changes by motivated variations; a wrong allocation is cancelled.
 */
export const compensationFunds = pgTable(
  'compensation_funds',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: mofFundKindEnum('kind').notNull(),
    // E.g. «FIS 2026/27», «Funzioni strumentali».
    title: text('title').notNull(),
    amountCents: integer('amount_cents').notNull(),
    // The ministerial note or the act of the allocation.
    reference: text('reference'),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('compensation_funds', t),
    index('compensation_funds_year_idx').on(t.schoolYearId),
    check('compensation_funds_title_check', sql`btrim(${t.title}) <> ''`),
    check('compensation_funds_amount_check', sql`${t.amountCents} >= 0`),
    sameSchool(
      'compensation_funds_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
  ],
);

/** A motivated variation of an allocation (an economy, a new assignment, a cut), in cents. */
export const compensationVariations = pgTable(
  'compensation_variations',
  {
    ...tenantColumns(),
    fundId: text('fund_id').notNull(),
    deltaCents: integer('delta_cents').notNull(),
    reason: text('reason').notNull(),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('compensation_variations', t),
    index('compensation_variations_fund_idx').on(t.fundId),
    check('compensation_variations_delta_check', sql`${t.deltaCents} <> 0`),
    check('compensation_variations_reason_check', sql`btrim(${t.reason}) <> ''`),
    sameSchool(
      'compensation_variations_fund_fk',
      { schoolId: t.schoolId, column: t.fundId },
      compensationFunds,
    ),
  ],
);

/**
 * A line of the integrative bargaining of the school on an allocation: an activity or a figure
 * («Coordinatori di classe», «Commissione orario»), paid by the hour at a rate or as a lump sum.
 * The amount is stored and checked against hours × rate.
 */
export const compensationLines = pgTable(
  'compensation_lines',
  {
    ...tenantColumns(),
    fundId: text('fund_id').notNull(),
    title: text('title').notNull(),
    basis: compensationBasisEnum('basis').notNull(),
    hours: integer('hours'),
    hourlyRateCents: integer('hourly_rate_cents'),
    amountCents: integer('amount_cents').notNull(),
    // What the register knows that this line pays (REPORT_SOURCES of the domain, COMP-4): the
    // report of an appointment on it is proposed from them. The school's choice; none by default.
    reportSources: text('report_sources').array().notNull().default(sql`'{}'`),
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('compensation_lines', t),
    check(
      'compensation_lines_report_sources_check',
      sql`${t.reportSources} <@ '{recovery_course,help_desk,enrichment,pcto_tutoring,cover_extra_hours}'::text[]`,
    ),
    index('compensation_lines_fund_idx').on(t.fundId),
    check('compensation_lines_title_check', sql`btrim(${t.title}) <> ''`),
    check(
      'compensation_lines_amount_check',
      sql`(${t.basis} = 'hourly' and ${t.hours} > 0 and ${t.hourlyRateCents} > 0 and ${t.amountCents} = ${t.hours} * ${t.hourlyRateCents}) or (${t.basis} = 'lump_sum' and ${t.hours} is null and ${t.hourlyRateCents} is null and ${t.amountCents} > 0)`,
    ),
    sameSchool(
      'compensation_lines_fund_fk',
      { schoolId: t.schoolId, column: t.fundId },
      compensationFunds,
    ),
  ],
);

/**
 * An appointment (nomina) of the principal on a line of the bargaining: the duties, the period,
 * the expected compensation and the deadline to answer, protocolled when issued. The person
 * accepts it (which commits the budget and, with a kind, adds the assignment to the organigram)
 * or declines it with a reason; the answer is given once.
 */
export const staffAppointments = pgTable(
  'staff_appointments',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    lineId: text('line_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    duties: text('duties').notNull(),
    startsOn: date('starts_on').notNull(),
    endsOn: date('ends_on').notNull(),
    basis: compensationBasisEnum('basis').notNull(),
    hours: integer('hours'),
    hourlyRateCents: integer('hourly_rate_cents'),
    amountCents: integer('amount_cents').notNull(),
    respondBy: date('respond_by').notNull(),
    // With a kind, the accepted appointment becomes an assignment of the organigram.
    assignmentKind: staffAssignmentKindEnum('assignment_kind'),
    protocolEntryId: text('protocol_entry_id').notNull(),
    issuedBy: text('issued_by')
      .notNull()
      .references(() => users.id),
    status: appointmentStatusEnum('status').notNull().default('issued'),
    answeredAt: timestamp('answered_at', { withTimezone: true }),
    declineReason: text('decline_reason'),
    staffAssignmentId: text('staff_assignment_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('staff_appointments', t),
    index('staff_appointments_user_idx').on(t.userId, t.status),
    index('staff_appointments_line_idx').on(t.lineId),
    check('staff_appointments_title_check', sql`btrim(${t.title}) <> ''`),
    check('staff_appointments_dates_check', sql`${t.endsOn} >= ${t.startsOn}`),
    check(
      'staff_appointments_amount_check',
      sql`(${t.basis} = 'hourly' and ${t.hours} > 0 and ${t.hourlyRateCents} > 0 and ${t.amountCents} = ${t.hours} * ${t.hourlyRateCents}) or (${t.basis} = 'lump_sum' and ${t.hours} is null and ${t.hourlyRateCents} is null and ${t.amountCents} > 0)`,
    ),
    check(
      'staff_appointments_answer_check',
      sql`(${t.status} = 'issued' and ${t.answeredAt} is null and ${t.declineReason} is null) or (${t.status} = 'accepted' and ${t.answeredAt} is not null and ${t.declineReason} is null) or (${t.status} = 'declined' and ${t.answeredAt} is not null and ${t.declineReason} is not null and btrim(${t.declineReason}) <> '' and ${t.staffAssignmentId} is null)`,
    ),
    sameSchool(
      'staff_appointments_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'staff_appointments_line_fk',
      { schoolId: t.schoolId, column: t.lineId },
      compensationLines,
    ),
    sameSchool(
      'staff_appointments_protocol_entry_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    sameSchool(
      'staff_appointments_staff_assignment_fk',
      { schoolId: t.schoolId, column: t.staffAssignmentId },
      staffAssignments,
    ),
  ],
);

/**
 * The report of the activities done under an accepted appointment (rendiconto): the hours done
 * (by the hour) and what was done, with the amount due; the principal approves an amount up to it
 * or rejects it with a note (the person then reports again); the DSGA records the payment.
 */
export const appointmentReports = pgTable(
  'appointment_reports',
  {
    ...tenantColumns(),
    appointmentId: text('appointment_id').notNull(),
    hoursDone: integer('hours_done'),
    activities: text('activities').notNull(),
    dueCents: integer('due_cents').notNull(),
    submittedBy: text('submitted_by')
      .notNull()
      .references(() => users.id),
    reviewedBy: text('reviewed_by').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    approvedCents: integer('approved_cents'),
    reviewNote: text('review_note'),
    paidOn: date('paid_on'),
    paidBy: text('paid_by').references(() => users.id),
    // E.g. the number of the payroll run or of the payment order.
    paymentReference: text('payment_reference'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('appointment_reports', t),
    index('appointment_reports_appointment_idx').on(t.appointmentId),
    // One live report per appointment: a rejected or cancelled one makes room for the next.
    uniqueIndex('appointment_reports_live_idx')
      .on(t.appointmentId)
      .where(
        sql`${t.cancelledAt} is null and not (${t.reviewedAt} is not null and ${t.approvedCents} is null)`,
      ),
    check('appointment_reports_activities_check', sql`btrim(${t.activities}) <> ''`),
    check('appointment_reports_hours_check', sql`${t.hoursDone} is null or ${t.hoursDone} >= 0`),
    check(
      'appointment_reports_review_check',
      sql`(${t.reviewedAt} is null and ${t.reviewedBy} is null and ${t.approvedCents} is null and ${t.reviewNote} is null) or (${t.reviewedAt} is not null and ${t.reviewedBy} is not null and ((${t.approvedCents} between 0 and ${t.dueCents}) or (${t.approvedCents} is null and ${t.reviewNote} is not null and btrim(${t.reviewNote}) <> '')))`,
    ),
    check(
      'appointment_reports_payment_check',
      sql`(${t.paidOn} is null and ${t.paidBy} is null and ${t.paymentReference} is null) or (${t.paidOn} is not null and ${t.paidBy} is not null and ${t.approvedCents} is not null)`,
    ),
    sameSchool(
      'appointment_reports_appointment_fk',
      { schoolId: t.schoolId, column: t.appointmentId },
      staffAppointments,
    ),
  ],
);
