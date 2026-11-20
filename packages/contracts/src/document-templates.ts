import { z } from 'zod';
import { CancellationSchema, idOf } from './common';
import { RoleSchema } from './me';
import { ACT_CHANNELS } from './paper-or-register';

// Kept in sync with packages/domain/src/vocabulary.ts and document-templates.ts (a test in
// apps/api checks it). Requests accept the known values; responses are plain strings, because
// values are added over time and clients tolerate unknown ones.
export const DOCUMENT_TEMPLATE_SCOPES = [
  'teaching',
  'class',
  'person',
  'project',
  'trip',
  'department',
  'campus',
  'school',
] as const;
export const DOCUMENT_TEMPLATE_STATUSES = ['active', 'retired'] as const;
export const TEMPLATE_FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'choice',
  'multi_choice',
  'table',
  'signature',
  'attachment',
] as const;
export const TEMPLATE_FILLERS = [
  'teaching_teacher',
  'class_coordinator',
  'class_council',
  'person',
  'project_referent',
  'trip_leader',
  'department_coordinator',
  'campus_head',
  'office',
  'presidenza',
] as const;
export const TEMPLATE_RECIPIENT_OFFICES = [
  'students_office',
  'staff_office',
  'presidenza',
  'dsga',
] as const;
export const TEMPLATE_SIGNERS = [
  'author',
  'class_coordinator',
  'class_council',
  'student_representatives',
  'guardian_representatives',
  'presidenza',
  'dsga',
] as const;
export const TEMPLATE_VISIBILITIES = [
  'author_and_recipients',
  'class_council',
  'families',
] as const;
/** TODO(ORD-2): the vocabulary of the school orders comes with ORD-2; this is ORD-1's proposal. */
export const TEMPLATE_SCHOOL_ORDERS = [
  'infanzia',
  'primaria',
  'secondaria_primo_grado',
  'secondaria_secondo_grado',
  'cpia_alfabetizzazione',
  'cpia_primo_livello',
  'adulti_secondo_livello',
] as const;

const Key = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'expected a key like `class_profile`');
const Label = z.string().trim().min(1).max(300);
const Help = z.string().trim().max(2000).nullish();
const Source = z.string().max(100).nullish();

export const TemplateFieldSchema = z.object({
  key: Key,
  label: Label,
  type: z.enum(TEMPLATE_FIELD_TYPES),
  required: z.boolean().default(false),
  help: Help,
  /** A source code of the catalog of DOC-2 that prefills the field; none = by hand. */
  source: Source,
  /** Only for `choice` and `multi_choice`. */
  options: z.array(z.string().trim().min(1).max(300)).max(50).optional(),
  /** Only for `table`. */
  columns: z
    .array(z.object({ key: Key, label: Label }))
    .max(20)
    .optional(),
});

export const TemplateSectionSchema = z.object({
  key: Key,
  title: Label,
  help: Help,
  source: Source,
  fields: z.array(TemplateFieldSchema).max(100),
});

/** Sections in the order of the document. */
export const TemplateDefinitionSchema = z.object({
  sections: z.array(TemplateSectionSchema).max(50),
});

export const TemplateRecipientSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('office'), office: z.enum(TEMPLATE_RECIPIENT_OFFICES) }),
  z.object({ kind: z.literal('role'), role: RoleSchema }),
]);

export const TemplateDeadlineSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({
    kind: z.literal('yearly'),
    month: z.number().int().min(1).max(12),
    day: z.number().int().min(1).max(31),
  }),
  z.object({ kind: z.literal('days_before'), days: z.number().int().min(1).max(365) }),
]);

/** Each choice omitted takes the initial value of the domain for the scope. */
export const TemplateSettingsInputSchema = z.object({
  filledBy: z.array(z.enum(TEMPLATE_FILLERS)).min(1).max(10).optional(),
  recipients: z.array(TemplateRecipientSchema).min(1).max(10).optional(),
  signatures: z.array(z.enum(TEMPLATE_SIGNERS)).max(10).optional(),
  channel: z.enum(ACT_CHANNELS).optional(),
  protocol: z.boolean().optional(),
  albo: z.boolean().optional(),
  visibility: z.enum(TEMPLATE_VISIBILITIES).optional(),
  deadline: TemplateDeadlineSchema.optional(),
});

export const NewTemplateVersionSchema = z.object({
  definition: TemplateDefinitionSchema,
  settings: TemplateSettingsInputSchema.default({}),
});

export const CreateDocumentTemplateSchema = z.object({
  name: z.string().trim().min(3).max(200),
  description: z.string().trim().max(2000).nullish(),
  scope: z.enum(DOCUMENT_TEMPLATE_SCOPES),
  /** Empty = every order of the school. */
  schoolOrders: z.array(z.enum(TEMPLATE_SCHOOL_ORDERS)).max(10).default([]),
  /** Empty = every course. */
  courseIds: z.array(idOf('course')).max(100).default([]),
  /** Years of course (1–5); empty = all. */
  classLevels: z.array(z.number().int().min(1).max(5)).max(5).default([]),
  definition: TemplateDefinitionSchema,
  settings: TemplateSettingsInputSchema.default({}),
});

export const RetireDocumentTemplateSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const DocumentTemplateVersionSchema = z.object({
  id: z.string(),
  version: z.number(),
  definition: z.object({ sections: z.array(z.record(z.string(), z.unknown())) }).loose(),
  settings: z.object({
    filledBy: z.array(z.string()),
    recipients: z.array(z.object({ kind: z.string() }).loose()),
    signatures: z.array(z.string()),
    channel: z.string(),
    protocol: z.boolean(),
    albo: z.boolean(),
    visibility: z.string(),
    deadline: z.object({ kind: z.string() }).loose(),
  }),
  createdAt: z.string(),
  createdBy: z.string(),
});

export const DocumentTemplateSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  scope: z.string(),
  schoolOrders: z.array(z.string()),
  courseIds: z.array(z.string()),
  classLevels: z.array(z.number()),
  /** `active` or `retired`; new values may be added. */
  status: z.string(),
  latestVersion: z.number(),
  createdAt: z.string(),
  retirement: CancellationSchema,
});

export const DocumentTemplateSchema = DocumentTemplateSummarySchema.extend({
  /** Oldest first. */
  versions: z.array(DocumentTemplateVersionSchema),
});

export const DocumentTemplateListQuerySchema = z.object({
  status: z.enum(DOCUMENT_TEMPLATE_STATUSES).optional(),
});

export type TemplateDefinitionInput = z.infer<typeof TemplateDefinitionSchema>;
export type TemplateSettingsInput = z.infer<typeof TemplateSettingsInputSchema>;
export type NewTemplateVersion = z.infer<typeof NewTemplateVersionSchema>;
export type CreateDocumentTemplate = z.infer<typeof CreateDocumentTemplateSchema>;
export type RetireDocumentTemplate = z.infer<typeof RetireDocumentTemplateSchema>;
export type DocumentTemplateVersion = z.infer<typeof DocumentTemplateVersionSchema>;
export type DocumentTemplateSummary = z.infer<typeof DocumentTemplateSummarySchema>;
export type DocumentTemplate = z.infer<typeof DocumentTemplateSchema>;
export type DocumentTemplateListQuery = z.infer<typeof DocumentTemplateListQuerySchema>;
