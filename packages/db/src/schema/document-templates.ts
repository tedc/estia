import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { documentTemplateScopeEnum } from './enums';
import { users } from './users';

/**
 * A template of a school document (DOC-1): what it is about (scope) and where it applies (school
 * orders, courses, years of course; empty = all). Its content is in `document_template_versions`.
 * Retired by cancellation (who, when, why), never deleted: documents filled from it keep it.
 */
export const documentTemplates = pgTable(
  'document_templates',
  {
    ...tenantColumns(),
    name: text('name').notNull(),
    description: text('description'),
    scope: documentTemplateScopeEnum('scope').notNull(),
    // School levels (ordini di scuola, SCHOOL_LEVELS); empty = all. Checked by the domain.
    schoolOrders: text('school_orders').array().notNull().default(sql`'{}'`),
    // Ids of `courses` of the school, checked by the API inside the tenant (no FK on an array).
    courseIds: text('course_ids').array().notNull().default(sql`'{}'`),
    classLevels: smallint('class_levels').array().notNull().default(sql`'{}'`),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('document_templates', t),
    // A filled document carries the scope of its template (DOC-3).
    unique('document_templates_scope_unique').on(t.schoolId, t.id, t.scope),
    check('document_templates_name_check', sql`length(btrim(${t.name})) between 1 and 200`),
    check(
      'document_templates_retired_check',
      sql`(${t.cancelledAt} is null and ${t.cancelledBy} is null and ${t.cancellationReason} is null) or (${t.cancelledAt} is not null and ${t.cancelledBy} is not null and ${t.cancellationReason} is not null)`,
    ),
    // One template in use per name: a retired one frees its name.
    uniqueIndex('document_templates_active_name_unique')
      .on(t.schoolId, sql`lower(btrim(${t.name}))`)
      .where(sql`${t.cancelledAt} is null`),
  ],
);

/**
 * A version of a template: the definition (ordered sections of typed fields, with the sources
 * that prefill them) and the other choices (who fills, who receives, signatures, channel,
 * protocol, albo, visibility, proposed deadline). Only added, never changed: a document stays
 * bound to the version it was born with (DOC-3).
 */
export const documentTemplateVersions = pgTable(
  'document_template_versions',
  {
    ...tenantColumns(),
    templateId: text('template_id').notNull(),
    version: smallint('version').notNull(),
    // { sections: [...] }: packages/domain/src/document-templates.ts › TemplateDefinition.
    definition: jsonb('definition').notNull(),
    filledBy: text('filled_by').array().notNull(),
    // [{ kind: 'office', office } | { kind: 'role', role }]
    recipients: jsonb('recipients').notNull(),
    signatures: text('signatures').array().notNull().default(sql`'{}'`),
    // ActChannel of packages/domain/src/paper-or-register.ts: register, paper, both.
    channel: text('channel').notNull().default('register'),
    protocol: boolean('protocol').notNull().default(false),
    albo: boolean('albo').notNull().default(false),
    visibility: text('visibility').notNull().default('author_and_recipients'),
    // { kind: 'none' } | { kind: 'yearly', month, day } | { kind: 'days_before', days }
    deadline: jsonb('deadline').notNull().default({ kind: 'none' }),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('document_template_versions', t),
    unique('document_template_versions_unique').on(t.schoolId, t.templateId, t.version),
    // A filled document points at a version of its own template (DOC-3).
    unique('document_template_versions_template_id_unique').on(t.schoolId, t.templateId, t.id),
    index('document_template_versions_template_idx').on(t.templateId),
    check('document_template_versions_version_check', sql`${t.version} > 0`),
    check(
      'document_template_versions_json_check',
      sql`jsonb_typeof(${t.definition}) = 'object' and jsonb_typeof(${t.recipients}) = 'array' and jsonb_typeof(${t.deadline}) = 'object'`,
    ),
    check('document_template_versions_filled_by_check', sql`cardinality(${t.filledBy}) > 0`),
    check('document_template_versions_albo_check', sql`not ${t.albo} or ${t.protocol}`),
    sameSchool(
      'document_template_versions_template_fk',
      { schoolId: t.schoolId, column: t.templateId },
      documentTemplates,
    ),
  ],
);
