import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { compensationBasisEnum, mofFundKindEnum } from './enums';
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
    recordedBy: text('recorded_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('compensation_lines', t),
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
