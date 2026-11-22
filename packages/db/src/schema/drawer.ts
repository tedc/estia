import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
} from 'drizzle-orm/pg-core';
import { assessments } from './agenda';
import { attachments } from './attachments';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { drawerGenreEnum } from './enums';
import { classGroups } from './structure';
import { users } from './users';

/**
 * An item of the teacher's drawer (TOOL-48, decision «Il cassetto del docente» of 21/11/2026): a
 * test paper, a lesson deck, notes on teaching, a concept map. Read only by its owner (a second,
 * restrictive RLS policy on `app.user_id`, migration 0314); never by students and families. Its
 * content is in `drawer_versions`. Withdrawn with a reason, never deleted. Teaching work only:
 * no column for a student, ever (TOOL-57).
 */
export const drawerItems = pgTable(
  'drawer_items',
  {
    ...tenantColumns(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => users.id),
    genre: drawerGenreEnum('genre').notNull(),
    title: text('title').notNull(),
    // Levels joined by `/` («Seconde/Romanico»), normalized by the domain; null = no folder.
    folder: text('folder'),
    classGroupId: text('class_group_id'),
    // The year of course (anno di corso) it is meant for, when not one class.
    classLevel: smallint('class_level'),
    topics: text('topics').array().notNull().default(sql`'{}'`),
    // A template the teacher starts from again (modello).
    isTemplate: boolean('is_template').notNull().default(false),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('drawer_items', t),
    index('drawer_items_owner_idx').on(t.schoolId, t.ownerId),
    check('drawer_items_title_check', sql`length(btrim(${t.title})) between 1 and 200`),
    check(
      'drawer_items_folder_check',
      sql`${t.folder} is null or length(${t.folder}) between 1 and 700`,
    ),
    check(
      'drawer_items_class_level_check',
      sql`${t.classLevel} is null or ${t.classLevel} between 1 and 13`,
    ),
    check('drawer_items_topics_check', sql`cardinality(${t.topics}) <= 30`),
    check(
      'drawer_items_withdrawn_check',
      sql`(${t.cancelledAt} is null and ${t.cancelledBy} is null and ${t.cancellationReason} is null) or (${t.cancelledAt} is not null and ${t.cancelledBy} is not null and ${t.cancellationReason} is not null)`,
    ),
    sameSchool(
      'drawer_items_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
  ],
);

/**
 * A version of a drawer item: only added, never changed. The content is the file of the tool of
 * its genre (for `test_paper` the file of «Verifica», with its own version in `content_version`),
 * checked by the API with the schema of the genre; `sha256` is the server's fingerprint of it.
 */
export const drawerVersions = pgTable(
  'drawer_versions',
  {
    ...tenantColumns(),
    itemId: text('item_id').notNull(),
    version: integer('version').notNull(),
    content: jsonb('content').notNull(),
    contentVersion: integer('content_version').notNull(),
    sha256: text('sha256').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('drawer_versions', t),
    unique('drawer_versions_unique').on(t.schoolId, t.itemId, t.version),
    unique('drawer_versions_item_id_unique').on(t.schoolId, t.itemId, t.id),
    check('drawer_versions_version_check', sql`${t.version} > 0 and ${t.contentVersion} > 0`),
    check('drawer_versions_content_check', sql`jsonb_typeof(${t.content}) = 'object'`),
    check('drawer_versions_sha256_check', sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check('drawer_versions_size_check', sql`${t.sizeBytes} > 0`),
    sameSchool('drawer_versions_item_fk', { schoolId: t.schoolId, column: t.itemId }, drawerItems),
  ],
);

/**
 * A version of a drawer item given as the paper of a planned assessment (PRV-1): the paper is an
 * attachment of the assessment (its rules of release and readers), and this row remembers which
 * version it was. Only added: withdrawing the attachment withdraws the paper.
 */
export const drawerGivenPapers = pgTable(
  'drawer_given_papers',
  {
    ...tenantColumns(),
    itemId: text('item_id').notNull(),
    versionId: text('version_id').notNull(),
    assessmentId: text('assessment_id').notNull(),
    attachmentId: text('attachment_id').notNull(),
    givenBy: text('given_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('drawer_given_papers', t),
    unique('drawer_given_papers_attachment_unique').on(t.schoolId, t.attachmentId),
    index('drawer_given_papers_item_idx').on(t.schoolId, t.itemId),
    index('drawer_given_papers_assessment_idx').on(t.schoolId, t.assessmentId),
    // The version belongs to the item: (school, item, version) together.
    foreignKey({
      name: 'drawer_given_papers_version_fk',
      columns: [t.schoolId, t.itemId, t.versionId],
      foreignColumns: [drawerVersions.schoolId, drawerVersions.itemId, drawerVersions.id],
    }),
    sameSchool(
      'drawer_given_papers_assessment_fk',
      { schoolId: t.schoolId, column: t.assessmentId },
      assessments,
    ),
    sameSchool(
      'drawer_given_papers_attachment_fk',
      { schoolId: t.schoolId, column: t.attachmentId },
      attachments,
    ),
  ],
);
