import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts and staff-certificates.ts (a test in
// apps/api checks it).
export const STAFF_CERTIFICATE_KINDS = ['service', 'declaration'] as const;
export const STAFF_CERTIFICATE_FORMS = ['digital', 'paper'] as const;
export const STAFF_CERTIFICATE_SIGNERS = ['principal', 'dsga'] as const;
export const DECLARATION_PLACEHOLDERS = [
  'name',
  'qualification',
  'employment',
  'competitionClass',
  'serviceStart',
  'weeklyHours',
  'school',
  'date',
] as const;

export const DeclarationTemplateSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{2,40}$/, 'expected a short key: a-z, 0-9, _'),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(5000),
});
export type DeclarationTemplateInput = z.infer<typeof DeclarationTemplateSchema>;

/**
 * The school's choices on certificates and declarations of the personnel (PERS-11): the form
 * (digital act or paper) and whether the office may use the other one, who signs, the words in
 * place of the signature on a digital act, whether the hours are printed, the class of the
 * titolario, the models of declarations with their placeholders.
 */
export const StaffCertificateSettingsSchema = z.object({
  defaultForm: z.enum(STAFF_CERTIFICATE_FORMS),
  otherFormAllowed: z.boolean(),
  signer: z.enum(STAFF_CERTIFICATE_SIGNERS),
  digitalSignatureNote: z.string().trim().max(300),
  includeHours: z.boolean(),
  /** A class of the default titolario, «VII.2». */
  classCode: z.string().regex(/^[IVX]+(\.\d{1,2})?$/, 'expected a class of the titolario'),
  templates: z.array(DeclarationTemplateSchema).max(30),
});
export type StaffCertificateSettings = z.infer<typeof StaffCertificateSettingsSchema>;

/** As read: the school's choices and the register's suggested ones, to go back to them. */
export const StaffCertificateSettingsViewSchema = StaffCertificateSettingsSchema.extend({
  defaults: StaffCertificateSettingsSchema,
});
export type StaffCertificateSettingsView = z.infer<typeof StaffCertificateSettingsViewSchema>;

/**
 * A certificate issued from the personal file. A service certificate is built from the legal
 * position; a declaration carries its text, with the placeholders the register fills. `form` left
 * out: the school's default. `requestId`: the request of the desk it answers.
 */
export const IssueStaffCertificateSchema = z
  .object({
    kind: z.enum(STAFF_CERTIFICATE_KINDS),
    form: z.enum(STAFF_CERTIFICATE_FORMS).optional(),
    /** What it is for, printed on it («uso: domanda di mutuo»). */
    purpose: z.string().trim().min(2).max(300).optional(),
    /** A declaration: its title (usually the model's) and its text. */
    title: z.string().trim().min(3).max(120).optional(),
    body: z.string().trim().min(10).max(5000).optional(),
    requestId: idOf('staffRequest').optional(),
  })
  .refine((v) => v.kind === 'service' || (v.title !== undefined && v.body !== undefined), {
    message: 'a declaration has a title and a text',
    path: ['body'],
  })
  .refine((v) => v.kind === 'declaration' || (v.title === undefined && v.body === undefined), {
    message: 'a service certificate is built from the legal position',
    path: ['body'],
  });
export type IssueStaffCertificate = z.infer<typeof IssueStaffCertificateSchema>;

export const IssuedStaffCertificateSchema = z.object({
  id: z.string(),
  form: z.enum(STAFF_CERTIFICATE_FORMS),
  /** The outgoing protocol number, «0000042/2026». */
  protocolSignature: z.string(),
  /** The fingerprint of the digital act; null on paper. */
  documentSha256: z.string().nullable(),
});
export type IssuedStaffCertificate = z.infer<typeof IssuedStaffCertificateSchema>;

export const StaffCertificateSchema = z.object({
  id: z.string(),
  userId: z.string(),
  displayName: z.string(),
  kind: z.enum(STAFF_CERTIFICATE_KINDS),
  form: z.enum(STAFF_CERTIFICATE_FORMS),
  title: z.string(),
  purpose: z.string().nullable(),
  protocolSignature: z.string(),
  issuedAt: z.string(),
  issuedBy: z.string(),
  requestId: z.string().nullable(),
  documentSha256: z.string().nullable(),
  cancellation: CancellationSchema,
});
export type StaffCertificate = z.infer<typeof StaffCertificateSchema>;

/** A request of a certificate at the desk still waiting for the office. */
export const PendingCertificateRequestSchema = z.object({
  id: z.string(),
  applicantId: z.string(),
  applicantName: z.string(),
  startsOn: z.string(),
  endsOn: z.string(),
  reason: z.string().nullable(),
  protocolSignature: z.string(),
  submittedAt: z.string(),
});
export type PendingCertificateRequest = z.infer<typeof PendingCertificateRequestSchema>;
