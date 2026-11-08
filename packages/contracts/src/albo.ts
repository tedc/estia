import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { STAFF_ASSIGNMENT_KINDS } from './organization';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const PUBLIC_NOTICE_KINDS = [
  'decree',
  'deliberation',
  'call',
  'ranking',
  'award',
  'other',
] as const;
export const PUBLIC_NOTICE_STATUSES = ['scheduled', 'published', 'archived', 'cancelled'] as const;

const Sha256 = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[0-9a-f]{64}$/, 'expected a SHA-256 in hex');

// ── Albo online ────────────────────────────────────────────────────────────

/**
 * An act to publish on the albo. The period starts today or on `publishedFrom` and lasts `days`
 * (default by kind, in the domain). The document is attached afterwards and must have the
 * fingerprint declared here. Personal data not necessary must be blacked out in the document.
 */
export const PublishNoticeSchema = z.object({
  kind: z.enum(PUBLIC_NOTICE_KINDS),
  subject: z.string().trim().min(3).max(1000),
  publishedFrom: DateSchema.optional(),
  days: z.number().int().min(1).max(366).optional(),
  protocolEntryId: idOf('protocolEntry').optional(),
  deliberationId: idOf('deliberation').optional(),
  circularId: idOf('communication').optional(),
  documentSha256: Sha256.optional(),
  /**
   * The unredacted original when `documentSha256` is a version with personal data blacked out
   * (Garante, linee guida 2014): attached as `public_notice_original`, for the office only.
   */
  originalSha256: Sha256.optional(),
});

export const PublishedNoticeSchema = z.object({
  id: z.string(),
  number: z.number(),
  year: z.number(),
  /** The number as written on the act, «12/2026». */
  signature: z.string(),
  publishedFrom: z.string(),
  publishedUntil: z.string(),
});

/** The referto di avvenuta pubblicazione of an act whose period has ended. */
export const PublicationReportSchema = z.object({
  noticeId: z.string(),
  signature: z.string(),
  subject: z.string(),
  publishedFrom: z.string(),
  publishedUntil: z.string(),
  days: z.number(),
  documentSha256: z.string().nullable(),
  statement: z.string(),
  issuedOn: z.string(),
});
export type PublicationReport = z.infer<typeof PublicationReportSchema>;

/** An act of the albo as the office sees it. */
export const NoticeSchema = PublishedNoticeSchema.extend({
  kind: z.enum(PUBLIC_NOTICE_KINDS),
  subject: z.string(),
  /** From the dates and today: in publication, then in the archive; or annulled. */
  status: z.enum(PUBLIC_NOTICE_STATUSES),
  registeredAt: z.string(),
  protocolEntryId: z.string().nullable(),
  deliberationId: z.string().nullable(),
  circularId: z.string().nullable(),
  documentSha256: z.string().nullable(),
  documentAttachmentId: z.string().nullable(),
  /** The unredacted original (office only), when the published document is blacked out. */
  originalSha256: z.string().nullable().optional(),
  originalAttachmentId: z.string().nullable().optional(),
  publishedBy: z.string(),
  publishedByName: z.string(),
  cancellation: CancellationSchema,
});

export const NoticeListQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2999).optional(),
});

// ── Amministrazione trasparente ────────────────────────────────────────────

/** The path of a section, like «bilanci/bilancio-preventivo»: up to three levels. */
export const TransparencySlugSchema = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*){0,2}$/,
    'expected a path like bilanci/bilancio-preventivo',
  );

/** A section: a path like «bilanci/bilancio-preventivo» (its parent must exist) and a title. */
export const AddTransparencySectionSchema = z.object({
  slug: TransparencySlugSchema,
  title: z.string().trim().min(2).max(300),
});

export const TransparencySectionSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  parentId: z.string().nullable(),
  position: z.number(),
  cancellation: CancellationSchema,
});

export const LoadedSectionsSchema = z.object({ added: z.number() });

/** A content of a section: text, a link, files attached afterwards; it may replace an older one. */
export const PublishTransparencyItemSchema = z.object({
  sectionId: idOf('transparencySection'),
  title: z.string().trim().min(3).max(500),
  body: z.string().trim().min(1).max(20_000).optional(),
  url: z
    .string()
    .trim()
    .url()
    .max(2000)
    .regex(/^https?:\/\//, 'expected an http(s) link')
    .optional(),
  replacesId: idOf('transparencyItem').optional(),
});

export const TransparencyItemSchema = z.object({
  id: z.string(),
  sectionId: z.string(),
  title: z.string(),
  body: z.string().nullable(),
  url: z.string().nullable(),
  replacesId: z.string().nullable(),
  /** The content that replaced this one, if any: a replaced content leaves the public page. */
  replacedById: z.string().nullable(),
  /** The date of the update, as the public page shows it. */
  publishedAt: z.string(),
  publishedBy: z.string(),
  publishedByName: z.string(),
  cancellation: CancellationSchema,
});

export const TransparencyItemListQuerySchema = z.object({
  sectionId: idOf('transparencySection').optional(),
});

// ── Public pages, without signing in ───────────────────────────────────────

export const MinistryCodeSchema = z
  .string()
  .regex(/^[A-Za-z0-9]{4,16}$/, 'expected a codice meccanografico');

export const PublicNoticesQuerySchema = z.object({
  /** `current`: in publication (and annulled during it); `archive`: the historical archive. */
  view: z.enum(['current', 'archive']).default('current'),
});

const PublicFileSchema = z.object({
  id: z.string(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
  sha256: z.string(),
});

const PublicSchoolSchema = z.object({ name: z.string(), ministryCode: z.string() });

/** An act as the public sees it: the fields of the act only, never who published it. */
export const PublicNoticeSchema = z.object({
  id: z.string(),
  number: z.number(),
  year: z.number(),
  signature: z.string(),
  kind: z.enum(PUBLIC_NOTICE_KINDS),
  /** Null in the archive: past its period an act leaves the albo with its personal data. */
  subject: z.string().nullable(),
  status: z.enum(PUBLIC_NOTICE_STATUSES),
  publishedFrom: z.string(),
  publishedUntil: z.string(),
  /** The protocol number of the act, «0000012/2026», when it was protocolled. */
  protocolSignature: z.string().nullable(),
  /** Downloadable only while in publication. */
  document: PublicFileSchema.nullable(),
  cancelledAt: z.string().nullable(),
  /** Null in the archive, like the subject. */
  cancellationReason: z.string().nullable(),
});

export const PublicAlboSchema = z.object({
  school: PublicSchoolSchema,
  view: z.enum(['current', 'archive']),
  notices: z.array(PublicNoticeSchema),
});

/**
 * The public organigram (ORG-2), in the section the school chose: names and assignments only,
 * never contacts, ids or dates, and only the kinds the presidenza publishes.
 */
export const PublicOrganigramSchema = z.object({
  /** The section of Amministrazione trasparente where it belongs. */
  sectionSlug: z.string(),
  /** The school year it describes, e.g. «2026/2027». */
  schoolYearLabel: z.string(),
  leadership: z.array(
    z.object({
      displayName: z.string(),
      role: z.enum(['principal', 'vice_principal', 'dsga']),
    }),
  ),
  assignments: z.array(
    z.object({
      displayName: z.string(),
      kind: z.enum(STAFF_ASSIGNMENT_KINDS),
      title: z.string(),
      /** E.g. «4ª B», for a class tutor. */
      className: z.string().nullable(),
      campusName: z.string().nullable(),
    }),
  ),
});

export const PublicTransparencySchema = z.object({
  school: PublicSchoolSchema,
  /** Null when the school does not publish its organigram, or has no school year yet. */
  organigram: PublicOrganigramSchema.nullable(),
  sections: z.array(
    z.object({
      slug: z.string(),
      title: z.string(),
      parentSlug: z.string().nullable(),
      items: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          body: z.string().nullable(),
          url: z.string().nullable(),
          updatedAt: z.string(),
          files: z.array(PublicFileSchema),
        }),
      ),
    }),
  ),
});

export type PublishNotice = z.infer<typeof PublishNoticeSchema>;
export type PublishedNotice = z.infer<typeof PublishedNoticeSchema>;
export type Notice = z.infer<typeof NoticeSchema>;
export type NoticeListQuery = z.infer<typeof NoticeListQuerySchema>;
export type AddTransparencySection = z.infer<typeof AddTransparencySectionSchema>;
export type TransparencySection = z.infer<typeof TransparencySectionSchema>;
export type LoadedSections = z.infer<typeof LoadedSectionsSchema>;
export type PublishTransparencyItem = z.infer<typeof PublishTransparencyItemSchema>;
export type TransparencyItem = z.infer<typeof TransparencyItemSchema>;
export type TransparencyItemListQuery = z.infer<typeof TransparencyItemListQuerySchema>;
export type PublicOrganigram = z.infer<typeof PublicOrganigramSchema>;
export type PublicNoticesQuery = z.infer<typeof PublicNoticesQuerySchema>;
export type PublicNotice = z.infer<typeof PublicNoticeSchema>;
export type PublicAlbo = z.infer<typeof PublicAlboSchema>;
export type PublicTransparency = z.infer<typeof PublicTransparencySchema>;
