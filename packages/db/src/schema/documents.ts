import { sql } from 'drizzle-orm';
import {
  check,
  index,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sameSchool, tenantColumns, tenantKey } from './columns';
import { documentKindEnum, documentStatusEnum } from './enums';
import { classGroups, schoolYears, teachings } from './structure';
import { users } from './users';

/**
 * A document of a teaching post (work plan, programme taught, final report) or of a class
 * (document of 15 May), with its state. The text is in `document_versions`; once approved the
 * document is final (trigger in the migration).
 */
export const schoolDocuments = pgTable(
  'school_documents',
  {
    ...tenantColumns(),
    schoolYearId: text('school_year_id').notNull(),
    kind: documentKindEnum('kind').notNull(),
    teachingId: text('teaching_id'),
    classGroupId: text('class_group_id').notNull(),
    status: documentStatusEnum('status').notNull().default('draft'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    submittedBy: text('submitted_by').references(() => users.id),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    approvedBy: text('approved_by').references(() => users.id),
    returnReason: text('return_reason'),
  },
  (t) => [
    tenantKey('school_documents', t),
    index('school_documents_class_idx').on(t.classGroupId),
    uniqueIndex('school_documents_teaching_unique')
      .on(t.kind, t.teachingId)
      .where(sql`${t.teachingId} is not null`),
    uniqueIndex('school_documents_class_unique')
      .on(t.kind, t.classGroupId)
      .where(sql`${t.teachingId} is null`),
    check(
      'school_documents_scope_check',
      sql`(${t.kind} = 'may_15_document' and ${t.teachingId} is null) or (${t.kind} <> 'may_15_document' and ${t.teachingId} is not null)`,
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
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
  },
  (t) => [
    tenantKey('document_versions', t),
    unique('document_versions_unique').on(t.documentId, t.version),
    check('document_versions_body_check', sql`btrim(${t.body}) <> ''`),
    sameSchool(
      'document_versions_document_fk',
      { schoolId: t.schoolId, column: t.documentId },
      schoolDocuments,
    ),
  ],
);
