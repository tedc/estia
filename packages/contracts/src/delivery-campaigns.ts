import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { DOCUMENT_TEMPLATE_SCOPES } from './document-templates';
import { DOCUMENT_STATUSES } from './documents';
import { ACT_CHANNELS } from './paper-or-register';
import { SCHOOL_LEVELS } from './structure';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DELIVERY_AUDIENCES = [
  'teaching_teachers',
  'class_coordinators',
  'people',
  'project_referents',
] as const;
export const DELIVERY_CAMPAIGN_STATUSES = ['open', 'closed', 'cancelled'] as const;
export const DELIVERY_STATES = [
  'pending',
  'overdue',
  'returned',
  'delivered',
  'delivered_late',
] as const;

/** A campaign (DOC-4): a template × who hands it in × a deadline, in a school year. */
export const CreateDeliveryCampaignSchema = z.object({
  templateId: idOf('documentTemplate'),
  /** Omitted: the current school year. */
  schoolYearId: idOf('schoolYear').optional(),
  title: z.string().trim().min(1).max(200),
  note: z.string().trim().max(2000).optional(),
  audience: z.enum(DELIVERY_AUDIENCES),
  /** The classes asked (teaching posts, coordinators); empty = every class of the template. */
  classGroupIds: z.array(idOf('classGroup')).max(500).default([]),
  /** The people asked (`people`); for `teaching_teachers`, only their posts. */
  personIds: z.array(idOf('user')).max(1000).default([]),
  /** Omitted: the deadline the template proposes for the year, when it has one. */
  deadline: DateSchema.optional(),
});

export const ChangeDeliveryDeadlineSchema = z.object({ deadline: DateSchema });

export const DeliveryCampaignListQuerySchema = z.object({
  schoolYearId: idOf('schoolYear').optional(),
});

/** The filters of the dashboard: campus (plesso), school order, class. */
export const DeliveriesQuerySchema = z.object({
  campusId: idOf('campus').optional(),
  schoolOrder: z.enum(SCHOOL_LEVELS).optional(),
  classGroupId: idOf('classGroup').optional(),
});

/** A document handed in on paper, recorded by the office (DOC-6): counts as handed in. */
export const RecordPaperDeliverySchema = z.object({
  /** The expected object: `tch_…`, `cls_…`, `usr_…` by the scope of the template. */
  objectId: z.string().min(1).max(64),
  deliveredOn: DateSchema,
  note: z.string().trim().max(500).optional(),
});

export const CancelPaperDeliverySchema = z.object({
  objectId: z.string().min(1).max(64),
  reason: z.string().trim().min(3).max(500),
});

export const DeliveryCountsSchema = z.object({
  pending: z.number(),
  overdue: z.number(),
  returned: z.number(),
  delivered: z.number(),
  delivered_late: z.number(),
  total: z.number(),
});

export const DeliveryCampaignSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  templateId: z.string(),
  templateName: z.string(),
  scope: z.enum(DOCUMENT_TEMPLATE_SCOPES),
  title: z.string(),
  note: z.string().nullable(),
  audience: z.enum(DELIVERY_AUDIENCES),
  classGroupIds: z.array(z.string()),
  personIds: z.array(z.string()),
  deadline: z.string(),
  /** What the template proposes for the year (null: none); the campaign may differ. */
  proposedDeadline: z.string().nullable(),
  status: z.enum(DELIVERY_CAMPAIGN_STATUSES),
  /** Where the template takes the document: register, paper, both. */
  channel: z.enum(ACT_CHANNELS),
  createdBy: z.string(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
  cancellation: CancellationSchema,
  counts: DeliveryCountsSchema,
});

export const PaperDeliverySchema = z.object({
  id: z.string(),
  deliveredOn: z.string(),
  recordedAt: z.string(),
  recordedBy: z.string(),
  note: z.string().nullable(),
});

/** One expected document of a campaign: whose it is, where it stands. */
export const DeliveryRowSchema = z.object({
  objectId: z.string(),
  teachingId: z.string().nullable(),
  classGroupId: z.string().nullable(),
  className: z.string().nullable(),
  campusId: z.string().nullable(),
  campusName: z.string().nullable(),
  schoolOrder: z.enum(SCHOOL_LEVELS).nullable(),
  subjectName: z.string().nullable(),
  /** Who hands it in; null for a class without a coordinator. */
  personId: z.string().nullable(),
  personName: z.string().nullable(),
  documentId: z.string().nullable(),
  documentStatus: z.enum(DOCUMENT_STATUSES).nullable(),
  returnReason: z.string().nullable(),
  state: z.enum(DELIVERY_STATES),
  channel: z.enum(['register', 'paper']).nullable(),
  deliveredOn: z.string().nullable(),
  paper: PaperDeliverySchema.nullable(),
});

export const DeliveryDashboardSchema = z.object({
  campaign: DeliveryCampaignSchema,
  rows: z.array(DeliveryRowSchema),
});

/** What the person must hand in: an open campaign and their expected document. */
export const MyDeliverySchema = DeliveryRowSchema.extend({
  campaignId: z.string(),
  title: z.string(),
  templateId: z.string(),
  templateName: z.string(),
  deadline: z.string(),
});

export type CreateDeliveryCampaign = z.infer<typeof CreateDeliveryCampaignSchema>;
export type ChangeDeliveryDeadline = z.infer<typeof ChangeDeliveryDeadlineSchema>;
export type DeliveryCampaignListQuery = z.infer<typeof DeliveryCampaignListQuerySchema>;
export type DeliveriesQuery = z.infer<typeof DeliveriesQuerySchema>;
export type RecordPaperDelivery = z.infer<typeof RecordPaperDeliverySchema>;
export type CancelPaperDelivery = z.infer<typeof CancelPaperDeliverySchema>;
export type DeliveryCampaign = z.infer<typeof DeliveryCampaignSchema>;
export type DeliveryRow = z.infer<typeof DeliveryRowSchema>;
export type DeliveryDashboard = z.infer<typeof DeliveryDashboardSchema>;
export type MyDelivery = z.infer<typeof MyDeliverySchema>;
