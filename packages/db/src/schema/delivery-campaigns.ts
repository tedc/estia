import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import {
  cancellationColumns,
  paperRecordColumns,
  sameSchool,
  tenantColumns,
  tenantKey,
} from './columns';
import { documentTemplates } from './document-templates';
import { deliveryAudienceEnum } from './enums';
import { schoolYears } from './structure';
import { users } from './users';

/**
 * A delivery campaign (DOC-4): one template × who must hand it in (the teaching posts of some
 * classes, the coordinators, chosen people) × a deadline, in a school year. Made by the office or
 * the presidenza; the deadline proposed by the template is changed for each campaign. Closed, or
 * cancelled with a reason, never deleted. Who has handed in is read from the documents
 * (`school_documents` of the template) and from the paper deliveries below.
 */
export const deliveryCampaigns = pgTable(
  'delivery_campaigns',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    templateId: text('template_id').notNull(),
    title: text('title').notNull(),
    note: text('note'),
    audience: deliveryAudienceEnum('audience').notNull(),
    // Ids of `class_groups` of the year (empty = every class of the template) and of `users` of
    // the personnel, checked by the API inside the tenant (no FK on an array).
    classGroupIds: text('class_group_ids').array().notNull().default(sql`'{}'`),
    personIds: text('person_ids').array().notNull().default(sql`'{}'`),
    deadline: date('deadline').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    closedBy: text('closed_by').references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('delivery_campaigns', t),
    index('delivery_campaigns_template_idx').on(t.templateId),
    check('delivery_campaigns_title_check', sql`length(btrim(${t.title})) between 1 and 200`),
    check(
      'delivery_campaigns_closed_check',
      sql`(${t.closedAt} is null) = (${t.closedBy} is null)`,
    ),
    check(
      'delivery_campaigns_cancelled_check',
      sql`(${t.cancelledAt} is null and ${t.cancelledBy} is null and ${t.cancellationReason} is null) or (${t.cancelledAt} is not null and ${t.cancelledBy} is not null and ${t.cancellationReason} is not null)`,
    ),
    // Closed or cancelled, not both.
    check('delivery_campaigns_final_check', sql`${t.closedAt} is null or ${t.cancelledAt} is null`),
    sameSchool(
      'delivery_campaigns_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'delivery_campaigns_template_fk',
      { schoolId: t.schoolId, column: t.templateId },
      documentTemplates,
    ),
  ],
);

/**
 * A document of a campaign handed in on paper, recorded by the office (HYB-1, DOC-6): it counts
 * as handed in on the day written. `object_id` is the expected object (a teaching post, a class,
 * a person), checked by the API against the campaign. Cancelled with a reason, never deleted.
 */
export const deliveryPaperRecords = pgTable(
  'delivery_paper_records',
  {
    ...tenantColumns(),
    campaignId: text('campaign_id').notNull(),
    objectId: text('object_id').notNull(),
    deliveredOn: date('delivered_on').notNull(),
    note: text('note'),
    ...paperRecordColumns(),
  },
  (t) => [
    tenantKey('delivery_paper_records', t),
    uniqueIndex('delivery_paper_records_standing_unique')
      .on(t.schoolId, t.campaignId, t.objectId)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'delivery_paper_records_cancelled_check',
      sql`(${t.cancelledAt} is null and ${t.cancelledBy} is null and ${t.cancellationReason} is null) or (${t.cancelledAt} is not null and ${t.cancelledBy} is not null and ${t.cancellationReason} is not null)`,
    ),
    sameSchool(
      'delivery_paper_records_campaign_fk',
      { schoolId: t.schoolId, column: t.campaignId },
      deliveryCampaigns,
    ),
  ],
);
