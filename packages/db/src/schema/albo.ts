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
import { communications } from './communications';
import { deliberations } from './deliberations';
import { publicNoticeKindEnum } from './enums';
import { protocolEntries } from './protocol';
import { users } from './users';

/**
 * An act published on the albo online (L. 69/2009, art. 32): number of the calendar year, gapless
 * and unique per school, period of publication, optional protocol entry, deliberation or
 * circular it publishes, fingerprint of its document. Never changed: annulled once with reason,
 * and the annulment stays visible. In publication or archived follows from the dates.
 */
export const publicNotices = pgTable(
  'public_notices',
  {
    ...tenantColumns(),
    year: smallint('year').notNull(),
    number: integer('number').notNull(),
    registeredAt: timestamp('registered_at', { withTimezone: true }).notNull(),
    publishedBy: text('published_by')
      .notNull()
      .references(() => users.id),
    kind: publicNoticeKindEnum('kind').notNull(),
    subject: text('subject').notNull(),
    publishedFrom: date('published_from').notNull(),
    publishedUntil: date('published_until').notNull(),
    protocolEntryId: text('protocol_entry_id'),
    deliberationId: text('deliberation_id'),
    circularId: text('circular_id'),
    documentSha256: text('document_sha256'),
    // The unredacted original, when the published document has personal data blacked out: the
    // office keeps it, the public never sees it.
    originalSha256: text('original_sha256'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('public_notices', t),
    uniqueIndex('public_notices_number_unique').on(t.schoolId, t.year, t.number),
    index('public_notices_published_idx').on(t.schoolId, t.publishedFrom),
    check('public_notices_number_check', sql`${t.number} > 0`),
    check(
      'public_notices_year_check',
      sql`${t.year} = extract(year from ${t.registeredAt} at time zone 'Europe/Rome')`,
    ),
    check('public_notices_subject_check', sql`btrim(${t.subject}) <> ''`),
    check('public_notices_period_check', sql`${t.publishedUntil} >= ${t.publishedFrom}`),
    check(
      'public_notices_sha256_check',
      sql`${t.documentSha256} is null or ${t.documentSha256} ~ '^[0-9a-f]{64}$'`,
    ),
    sameSchool(
      'public_notices_protocol_fk',
      { schoolId: t.schoolId, column: t.protocolEntryId },
      protocolEntries,
    ),
    sameSchool(
      'public_notices_deliberation_fk',
      { schoolId: t.schoolId, column: t.deliberationId },
      deliberations,
    ),
    sameSchool(
      'public_notices_circular_fk',
      { schoolId: t.schoolId, column: t.circularId },
      communications,
    ),
  ],
);

/**
 * A section of Amministrazione trasparente (D.Lgs. 33/2013, annex): a path of slugs with its
 * parent, a title, an order. Configured by the school; retired, never deleted.
 */
export const transparencySections = pgTable(
  'transparency_sections',
  {
    ...tenantColumns(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    parentId: text('parent_id'),
    position: integer('position').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('transparency_sections', t),
    uniqueIndex('transparency_sections_slug_unique')
      .on(t.schoolId, t.slug)
      .where(sql`${t.cancelledAt} is null`),
    check(
      'transparency_sections_slug_check',
      sql`${t.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*){0,2}$'`,
    ),
    check('transparency_sections_title_check', sql`btrim(${t.title}) <> ''`),
    check(
      'transparency_sections_parent_check',
      sql`(${t.parentId} is null) = (strpos(${t.slug}, '/') = 0)`,
    ),
    sameSchool('transparency_sections_parent_fk', { schoolId: t.schoolId, column: t.parentId }, t),
  ],
);

/**
 * A content published in a section: text, a link, a file (attachment of kind
 * `transparency_item`), with the date it was published, which is the date of the update. A
 * content is not edited: a new one replaces it, or it is withdrawn with a reason.
 */
export const transparencyItems = pgTable(
  'transparency_items',
  {
    ...tenantColumns(),
    sectionId: text('section_id').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    url: text('url'),
    replacesId: text('replaces_id'),
    publishedBy: text('published_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('transparency_items', t),
    index('transparency_items_section_idx').on(t.sectionId),
    check('transparency_items_title_check', sql`btrim(${t.title}) <> ''`),
    check('transparency_items_url_check', sql`${t.url} is null or ${t.url} ~ '^https?://'`),
    sameSchool(
      'transparency_items_section_fk',
      { schoolId: t.schoolId, column: t.sectionId },
      transparencySections,
    ),
    sameSchool('transparency_items_replaces_fk', { schoolId: t.schoolId, column: t.replacesId }, t),
  ],
);
