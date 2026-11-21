import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { collegialBodies } from './bodies';
import { cancellationColumns, sameSchool, tenantColumns, tenantKey } from './columns';
import { documentTemplates, documentTemplateVersions } from './document-templates';
import { documentKindEnum, documentStatusEnum, documentTemplateScopeEnum } from './enums';
import { campuses, classGroups, schoolYears, teachings } from './structure';
import { fieldTrips } from './trips';
import { users } from './users';

// The columns of the objects of a document filled from a template (DOC-3), and which one each
// scope sets: a teaching post sets its class too; the school sets none. `project` waits for the
// projects of DOC-12, which adds its column here.
const OBJECT_COLUMNS = [
  'teaching_id',
  'class_group_id',
  'person_id',
  'trip_id',
  'body_id',
  'campus_id',
];
const OBJECT_OF_SCOPE: Record<string, readonly string[]> = {
  teaching: ['teaching_id', 'class_group_id'],
  class: ['class_group_id'],
  person: ['person_id'],
  trip: ['trip_id'],
  department: ['body_id'],
  campus: ['campus_id'],
  school: [],
};
const objectOf = (set: readonly string[]) =>
  OBJECT_COLUMNS.map((c) => `"${c}" is ${set.includes(c) ? 'not null' : 'null'}`).join(' and ');
const CUSTOM_SCOPE_CHECK = Object.entries(OBJECT_OF_SCOPE)
  .map(([scope, set]) => `("scope" = '${scope}' and ${objectOf(set)})`)
  .join(' or ');

/**
 * A document of a teaching post (work plan, programme taught, final report), of a class
 * (document of 15 May) or, `custom`, filled from a version of a template of the school on the
 * object of its scope (DOC-3), with its state. The text is in `document_versions`; once approved
 * the document is final (trigger in the migration); before, it is cancelled with a reason, never
 * deleted.
 */
export const schoolDocuments = pgTable(
  'school_documents',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: documentKindEnum('kind').notNull(),
    teachingId: text('teaching_id'),
    // Null only for a `custom` document whose object is not a class (a person, a trip…).
    classGroupId: text('class_group_id'),
    status: documentStatusEnum('status').notNull().default('draft'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    submittedBy: text('submitted_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by').references(() => users.id),
    returnReason: text('return_reason'),
    // DOC-3: the template and the version the document was born with, and its scope (the
    // template's, kept here so the object can be checked); only for `custom`.
    templateId: text('template_id'),
    templateVersionId: text('template_version_id'),
    scope: documentTemplateScopeEnum('scope'),
    personId: text('person_id').references(() => users.id),
    tripId: text('trip_id'),
    // A department is a collegial body of kind `department`.
    bodyId: text('body_id'),
    campusId: text('campus_id'),
    ...cancellationColumns(),
  },
  (t) => [
    tenantKey('school_documents', t),
    index('school_documents_class_idx').on(t.classGroupId),
    // The four kinds of before: one document per kind and teaching post, or kind and class.
    uniqueIndex('school_documents_teaching_unique')
      .on(t.kind, t.teachingId)
      .where(
        sql`${t.teachingId} is not null and ${t.kind} <> 'custom' and ${t.cancelledAt} is null`,
      ),
    uniqueIndex('school_documents_class_unique')
      .on(t.kind, t.classGroupId)
      .where(sql`${t.teachingId} is null and ${t.kind} <> 'custom' and ${t.cancelledAt} is null`),
    // A template: one document per template, object and school year.
    uniqueIndex('school_documents_template_unique')
      .on(
        t.schoolId,
        t.templateId,
        t.schoolYearId,
        sql`coalesce(${t.teachingId}, ${t.classGroupId}, ${t.personId}, ${t.tripId}, ${t.bodyId}, ${t.campusId}, '')`,
      )
      .where(sql`${t.kind} = 'custom' and ${t.cancelledAt} is null`),
    index('school_documents_template_idx').on(t.templateId),
    check(
      'school_documents_scope_check',
      sql.raw(
        `("kind"::text = 'may_15_document' and "teaching_id" is null and "class_group_id" is not null) or ("kind"::text in ('work_plan', 'taught_programme', 'final_report') and "teaching_id" is not null and "class_group_id" is not null) or "kind"::text = 'custom'`,
      ),
    ),
    check(
      'school_documents_template_check',
      sql.raw(
        `("kind"::text <> 'custom' and "template_id" is null and "template_version_id" is null and "scope" is null and "person_id" is null and "trip_id" is null and "body_id" is null and "campus_id" is null) or ("kind"::text = 'custom' and "template_id" is not null and "template_version_id" is not null and "scope" is not null and (${CUSTOM_SCOPE_CHECK}))`,
      ),
    ),
    check(
      'school_documents_cancelled_check',
      sql`(${t.cancelledAt} is null and ${t.cancelledBy} is null and ${t.cancellationReason} is null) or (${t.cancelledAt} is not null and ${t.cancelledBy} is not null and ${t.cancellationReason} is not null)`,
    ),
    check(
      'school_documents_approved_check',
      sql`(${t.status} = 'approved') = (${t.approvedAt} is not null and ${t.approvedBy} is not null)`,
    ),
    sameSchool(
      'school_documents_school_year_fk',
      { schoolId: t.schoolId, column: t.schoolYearId },
      schoolYears,
    ),
    sameSchool(
      'school_documents_teaching_fk',
      { schoolId: t.schoolId, column: t.teachingId },
      teachings,
    ),
    sameSchool(
      'school_documents_class_group_fk',
      { schoolId: t.schoolId, column: t.classGroupId },
      classGroups,
    ),
    // The scope is the template's, and the version is of the template.
    foreignKey({
      name: 'school_documents_template_fk',
      columns: [t.schoolId, t.templateId, t.scope],
      foreignColumns: [documentTemplates.schoolId, documentTemplates.id, documentTemplates.scope],
    }),
    foreignKey({
      name: 'school_documents_template_version_fk',
      columns: [t.schoolId, t.templateId, t.templateVersionId],
      foreignColumns: [
        documentTemplateVersions.schoolId,
        documentTemplateVersions.templateId,
        documentTemplateVersions.id,
      ],
    }),
    sameSchool('school_documents_trip_fk', { schoolId: t.schoolId, column: t.tripId }, fieldTrips),
    sameSchool(
      'school_documents_body_fk',
      { schoolId: t.schoolId, column: t.bodyId },
      collegialBodies,
    ),
    sameSchool(
      'school_documents_campus_fk',
      { schoolId: t.schoolId, column: t.campusId },
      campuses,
    ),
  ],
);

/** One version of the text of a document: only added, never edited. */
export const documentVersions = pgTable(
  'document_versions',
  {
    ...tenantColumns(),
    documentId: text('document_id').notNull(),
    version: smallint('version').notNull(),
    body: text('body').notNull(),
    // DOC-3: the values of the fields of a `custom` document, by key; `body` is their text.
    values: jsonb('values'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('document_versions', t),
    unique('document_versions_unique').on(t.documentId, t.version),
    check('document_versions_body_check', sql`btrim(${t.body}) <> ''`),
    check(
      'document_versions_values_check',
      sql`${t.values} is null or jsonb_typeof(${t.values}) = 'object'`,
    ),
    sameSchool(
      'document_versions_document_fk',
      { schoolId: t.schoolId, column: t.documentId },
      schoolDocuments,
    ),
  ],
);
