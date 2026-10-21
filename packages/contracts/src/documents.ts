import { z } from 'zod';
import { idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DOCUMENT_KINDS = [
  'work_plan',
  'taught_programme',
  'final_report',
  'may_15_document',
] as const;
export const DOCUMENT_STATUSES = ['draft', 'submitted', 'approved'] as const;

export const CreateDocumentSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  /** For the documents of a teaching post. */
  teachingId: idOf('teaching').optional(),
  /** For the document of 15 May. */
  classGroupId: idOf('classGroup').optional(),
  /** Omitted: the programme taught from the signed lessons, the 15 May headings, or empty. */
  body: z.string().trim().min(1).max(200_000).optional(),
});

export const AddDocumentVersionSchema = z.object({ body: z.string().trim().min(1).max(200_000) });
export const ReturnDocumentSchema = z.object({ reason: z.string().trim().min(3).max(1000) });

export const DocumentSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(DOCUMENT_KINDS),
  schoolYearId: z.string(),
  teachingId: z.string().nullable(),
  classGroupId: z.string(),
  status: z.enum(DOCUMENT_STATUSES),
  createdBy: z.string(),
  submittedAt: z.string().nullable(),
  approvedAt: z.string().nullable(),
  returnReason: z.string().nullable(),
});

export const DocumentSchema = DocumentSummarySchema.extend({
  versions: z.array(
    z.object({
      version: z.number(),
      body: z.string(),
      createdBy: z.string(),
      createdAt: z.string(),
    }),
  ),
});

export type CreateDocument = z.infer<typeof CreateDocumentSchema>;
export type AddDocumentVersion = z.infer<typeof AddDocumentVersionSchema>;
export type ReturnDocument = z.infer<typeof ReturnDocumentSchema>;
export type DocumentSummary = z.infer<typeof DocumentSummarySchema>;
export type SchoolDocument = z.infer<typeof DocumentSchema>;
