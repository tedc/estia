import { z } from 'zod';
import { CancellationSchema, idOf } from './common';
import { FieldValueSchema } from './document-sources';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DOCUMENT_KINDS = [
  'work_plan',
  'taught_programme',
  'final_report',
  'may_15_document',
  'custom',
] as const;
export const DOCUMENT_STATUSES = ['draft', 'submitted', 'approved'] as const;

/** The values of the fields of a document filled from a template, by field key. */
export const DocumentValuesSchema = z.record(z.string().max(40), FieldValueSchema);

export const CreateDocumentSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  /** For the documents of a teaching post. */
  teachingId: idOf('teaching').optional(),
  /** For the document of 15 May. */
  classGroupId: idOf('classGroup').optional(),
  /** Omitted: the programme taught from the signed lessons, the 15 May headings, or empty. */
  body: z.string().trim().min(1).max(200_000).optional(),
  /** `custom` (DOC-3): the template; the document is born from its latest version. */
  templateId: idOf('documentTemplate').optional(),
  /** `custom`: `tch_…`, `cls_…`, `usr_…`, `trp_…`, `bod_…` (department), `plx_…` by the scope. */
  objectId: z.string().min(1).max(64).optional(),
  /** `custom` of a person, a campus or the school: the year (omitted, the current one). */
  schoolYearId: idOf('schoolYear').optional(),
  /** `custom`: values over the draft the register prefills from its data. */
  values: DocumentValuesSchema.optional(),
});

/** A new version: the text (the four kinds of before) or the values of the fields (`custom`). */
export const AddDocumentVersionSchema = z
  .object({
    body: z.string().trim().min(1).max(200_000).optional(),
    values: DocumentValuesSchema.optional(),
  })
  .refine((v) => v.body !== undefined || v.values !== undefined, {
    message: 'expected `body` or `values`',
  });
export const ReturnDocumentSchema = z.object({ reason: z.string().trim().min(3).max(1000) });
/** Cancelling a document handed in by mistake (DOC-3): it stays, marked cancelled. */
export const CancelDocumentSchema = z.object({ reason: z.string().trim().min(3).max(500) });
export const DocumentListQuerySchema = z.object({
  templateId: idOf('documentTemplate').optional(),
});

export const DocumentSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(DOCUMENT_KINDS),
  schoolYearId: z.string(),
  teachingId: z.string().nullable(),
  /** Null only for a `custom` document whose object is not a class. */
  classGroupId: z.string().nullable(),
  status: z.enum(DOCUMENT_STATUSES),
  createdBy: z.string(),
  submittedAt: z.string().nullable(),
  approvedAt: z.string().nullable(),
  returnReason: z.string().nullable(),
  /** `custom` (DOC-3): the template, the version it was born with, its scope and object. */
  templateId: z.string().nullable(),
  templateVersion: z.number().nullable(),
  /** A scope of the templates; new values may be added. */
  scope: z.string().nullable(),
  objectId: z.string().nullable(),
  /** Set when the document was cancelled: it stays visible, marked cancelled. */
  cancellation: CancellationSchema,
});

export const DocumentSchema = DocumentSummarySchema.extend({
  versions: z.array(
    z.object({
      version: z.number(),
      body: z.string(),
      /** The values of the fields of a `custom` document; null for the four kinds of before. */
      values: z.record(z.string(), FieldValueSchema).nullable(),
      createdBy: z.string(),
      createdAt: z.string(),
    }),
  ),
});

export type CreateDocument = z.infer<typeof CreateDocumentSchema>;
export type AddDocumentVersion = z.infer<typeof AddDocumentVersionSchema>;
export type ReturnDocument = z.infer<typeof ReturnDocumentSchema>;
export type CancelDocument = z.infer<typeof CancelDocumentSchema>;
export type DocumentListQuery = z.infer<typeof DocumentListQuerySchema>;
export type DocumentValues = z.infer<typeof DocumentValuesSchema>;
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;
export type SchoolDocument = z.infer<typeof DocumentSchema>;
