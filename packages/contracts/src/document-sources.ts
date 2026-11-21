import { z } from 'zod';
import { idOf } from './common';
import { DOCUMENT_TEMPLATE_SCOPES } from './document-templates';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it). Responses
// are plain strings: values are added over time and clients tolerate unknown ones.
export const SOURCE_SCOPES = ['school', 'teaching', 'class', 'person', 'project', 'trip'] as const;
export const SOURCE_VALUE_TYPES = ['text', 'number', 'date', 'list', 'table'] as const;
export const SOURCE_PERSONAL_DATA = ['none', 'staff_names', 'student_names'] as const;

/** A source of the catalog (DOC-2): the data of the register that prefills a field. */
export const DocumentSourceSchema = z.object({
  /** Stable: `teaching.topics`. Codes are added, never renamed. */
  code: z.string(),
  /** What it hangs on: `school`, `teaching`, `class`, `person`, `project`, `trip`. */
  scope: z.string(),
  /** What it returns: `text`, `number`, `date`, `list`, `table`. */
  type: z.string(),
  label: z.string(),
  /** The columns of a `table` source. */
  columns: z.array(z.object({ key: z.string(), label: z.string() })).optional(),
  /** `none`, `staff_names`, `student_names`. */
  personal: z.string(),
  /** Whether a template may name it. */
  inTemplates: z.boolean(),
});
export type DocumentSource = z.infer<typeof DocumentSourceSchema>;

export const DocumentSourceListQuerySchema = z.object({
  /** Only the sources a template of this scope may name. */
  scope: z.enum(DOCUMENT_TEMPLATE_SCOPES).optional(),
});
export type DocumentSourceListQuery = z.infer<typeof DocumentSourceListQuerySchema>;

/** The object a document is about: a teaching post, a class, a person, a trip; none for the school. */
export const PrefillDocumentSchema = z.object({
  templateId: idOf('documentTemplate'),
  /** A version of the template; omitted, the latest. */
  version: z.number().int().min(1).optional(),
  /** `tch_…`, `cls_…`, `usr_…`, `trp_…` by the scope of the template; omitted for the school. */
  objectId: z.string().min(1).max(64).optional(),
});
export type PrefillDocument = z.infer<typeof PrefillDocumentSchema>;

/** The value of a field: text, number, ISO date, choices, rows of a table, or empty. */
export const FieldValueSchema = z.union([
  z.string(),
  z.number(),
  z.array(z.string()),
  z.array(z.record(z.string(), z.string())),
  z.null(),
]);

/** The draft: what the register filled from its data, and which sources had none. */
export const DocumentPrefillSchema = z.object({
  templateId: z.string(),
  versionId: z.string(),
  version: z.number().int(),
  scope: z.string(),
  objectId: z.string().nullable(),
  /** By field key: only the fields with a source. */
  values: z.record(z.string(), FieldValueSchema),
  prefilled: z.array(z.string()),
  /** Fields left empty: the register does not hold the data (yet). */
  empty: z.array(z.string()),
});
export type DocumentPrefill = z.infer<typeof DocumentPrefillSchema>;
