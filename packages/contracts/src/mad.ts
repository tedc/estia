import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { EMPLOYMENT_KINDS } from './staff-records';

// Kept in sync with packages/domain/src/mad.ts (a test in apps/api checks it).
export const MAD_ORDERS = ['received', 'family_name'] as const;
export const MAD_STATES = [
  'unconfirmed',
  'lapsed',
  'active',
  'superseded',
  'expired',
  'erased',
  'cancelled',
] as const;
export const MAD_ANSWERS = ['accepted', 'refused'] as const;
export const MAD_MAIL_KINDS = [
  'confirmation',
  'receipt',
  'convocation',
  'tax_code_reused',
] as const;
export const MAD_CONVOCATION_STATES = [
  'pending',
  'expired',
  'accepted',
  'refused',
  'withdrawn',
] as const;
export const MAD_MAIL_STATUSES = ['pending', 'sent', 'failed'] as const;

/**
 * How much the public form takes in a day (SEC-12): offers, kilobytes of curricula, automatic
 * protocol entries, and the kilobytes of one curriculum (never above the register's cap).
 */
export const MadLimitsSchema = z.object({
  dailySubmissions: z.number().int().min(1).max(10_000),
  dailyUploadKb: z.number().int().min(16).max(10_000_000),
  dailyProtocolEntries: z.number().int().min(1).max(10_000),
  curriculumMaxKb: z.number().int().min(16).max(51_200),
});
export type MadLimits = z.infer<typeof MadLimitsSchema>;

/**
 * What the school decides about the messe a disposizione (PERS-10): whether the public form
 * takes them, how long they are kept, what is asked, how the office reads them, the texts of the
 * privacy notice and of the declaration, where they are protocolled and for whom.
 */
export const MadSettingsSchema = z.object({
  open: z.boolean(),
  retentionMonths: z.number().int().min(1).max(120),
  confirmHours: z.number().int().min(1).max(720),
  responseHours: z.number().int().min(1).max(720),
  curriculumRequired: z.boolean(),
  phoneRequired: z.boolean(),
  birthDateRequired: z.boolean(),
  order: z.enum(MAD_ORDERS),
  privacyNotice: z.string().trim().min(20).max(6000),
  declaration: z.string().trim().min(10).max(2000),
  /** Titolario code («VII.1»): the class must exist in the school's titolario or the default one. */
  protocolClassCode: z
    .string()
    .trim()
    .regex(/^[IVX]{1,5}(\.\d{1,2}){0,2}$/, 'expected a titolario code'),
  /** Who the automatic protocol entries are registered for; null = the principal in office. */
  registrarId: idOf('user').nullable(),
  /** The daily caps of the public form (SEC-12): always in the answer; left out, they stay. */
  limits: MadLimitsSchema.optional(),
});
export type MadSettings = z.infer<typeof MadSettingsSchema>;

/** As read: the school's choice and the register's suggested texts, to go back to them. */
export const MadSettingsViewSchema = MadSettingsSchema.extend({
  limits: MadLimitsSchema,
  defaults: z.object({
    privacyNotice: z.string(),
    declaration: z.string(),
    limits: MadLimitsSchema,
  }),
});
export type MadSettingsView = z.infer<typeof MadSettingsViewSchema>;

/** The public form of a school (`GET /public/schools/:code/mad`). */
export const PublicMadFormSchema = z.object({
  school: z.object({ name: z.string(), ministryCode: z.string() }),
  open: z.boolean(),
  curriculumRequired: z.boolean(),
  phoneRequired: z.boolean(),
  birthDateRequired: z.boolean(),
  retentionMonths: z.number(),
  confirmHours: z.number(),
  privacyNotice: z.string(),
  declaration: z.string(),
  maxCurriculumBytes: z.number(),
});
export type PublicMadForm = z.infer<typeof PublicMadFormSchema>;

/** An offer from the public form. `website` is a field hidden to people: it must stay empty. */
export const SubmitMadSchema = z.object({
  familyName: z.string().trim().min(1).max(100),
  givenName: z.string().trim().min(1).max(100),
  taxCode: z.string().trim().min(16).max(22),
  birthDate: DateSchema.nullable().optional(),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(30).nullable().optional(),
  /** Classi di concorso or ATA profiles: «A-12», «ADSS», «CS». */
  posts: z.array(z.string().trim().min(1).max(20)).min(1).max(20),
  /** Titles: degree, qualifications, certificates, as the person writes them. */
  qualifications: z.string().trim().min(3).max(4000),
  /** Previous service and other notes, optional. */
  experience: z.string().trim().max(4000).nullable().optional(),
  declarationAccepted: z.boolean(),
  privacyAccepted: z.boolean(),
  website: z.string().max(200).optional(),
});
export type SubmitMad = z.infer<typeof SubmitMadSchema>;

/** The answer to a submission: the key to attach the curriculum, valid until `confirmBy`. */
export const SubmittedMadSchema = z.object({
  id: z.string(),
  uploadKey: z.string(),
  confirmBy: z.string(),
});
export type SubmittedMad = z.infer<typeof SubmittedMadSchema>;

const Secret = z.string().regex(/^[A-Za-z0-9_-]{32,64}$/, 'expected a key');

/** The curriculum, raw bytes in the body (`application/octet-stream`). */
export const UploadMadCurriculumQuerySchema = z.object({
  key: Secret,
  filename: z.string().trim().min(1).max(200),
});
export type UploadMadCurriculumQuery = z.infer<typeof UploadMadCurriculumQuerySchema>;

/** The link of the confirmation e-mail carries the token. */
export const ConfirmMadSchema = z.object({ token: Secret });
export type ConfirmMad = z.infer<typeof ConfirmMadSchema>;

export const ConfirmedMadSchema = z.object({
  protocolSignature: z.string(),
  registeredAt: z.string(),
  retainUntil: z.string(),
});
export type ConfirmedMad = z.infer<typeof ConfirmedMadSchema>;

export const MadConvocationSchema = z.object({
  id: z.string(),
  applicationId: z.string(),
  post: z.string(),
  employmentKind: z.enum(EMPLOYMENT_KINDS),
  weeklyMinutes: z.number(),
  startsOn: z.string(),
  endsOn: z.string(),
  convokedAt: z.string(),
  respondBy: z.string(),
  mail: z.enum(MAD_MAIL_STATUSES),
  state: z.enum(MAD_CONVOCATION_STATES),
  answerNote: z.string().nullable(),
});
export type MadConvocation = z.infer<typeof MadConvocationSchema>;

/** An offer, as the office of the personnel reads it. Erased ones keep only the posts. */
export const MadApplicationSchema = z.object({
  id: z.string(),
  state: z.enum(MAD_STATES),
  familyName: z.string(),
  givenName: z.string(),
  taxCode: z.string(),
  birthDate: z.string().nullable(),
  email: z.string(),
  phone: z.string().nullable(),
  posts: z.array(z.string()),
  qualifications: z.string(),
  experience: z.string().nullable(),
  submittedAt: z.string(),
  confirmedAt: z.string().nullable(),
  protocolSignature: z.string().nullable(),
  retainUntil: z.string().nullable(),
  curriculum: z
    .object({
      filename: z.string(),
      contentType: z.string(),
      sizeBytes: z.number(),
      sha256: z.string(),
    })
    .nullable(),
  cancellationReason: z.string().nullable(),
  convocations: z.array(MadConvocationSchema),
  /**
   * Another valid offer has the same codice fiscale with another e-mail (SEC-12): neither
   * replaced the other, the office checks who is who.
   */
  duplicateTaxCode: z.boolean(),
});
export type MadApplication = z.infer<typeof MadApplicationSchema>;

/** `post` filters by classe di concorso or profile; `state=active` (default) only valid ones. */
export const MadListQuerySchema = z.object({
  post: z.string().trim().min(1).max(20).optional(),
  state: z.enum(['active', 'all']).default('active'),
});
export type MadListQuery = z.infer<typeof MadListQuerySchema>;

/** Convokes some offers for one post; each gets an e-mail with the post and the deadline. */
export const ConvokeMadSchema = z
  .object({
    applicationIds: z.array(idOf('madApplication')).min(1).max(20),
    post: z.string().trim().min(1).max(20),
    employmentKind: z.enum(EMPLOYMENT_KINDS).default('short_term'),
    weeklyMinutes: z.number().int().min(60).max(3000),
    startsOn: DateSchema,
    endsOn: DateSchema,
  })
  .refine((v) => v.startsOn <= v.endsOn, { message: 'startsOn after endsOn', path: ['endsOn'] });
export type ConvokeMad = z.input<typeof ConvokeMadSchema>;

export const ConvokedMadSchema = z.object({ ids: z.array(z.string()), respondBy: z.string() });
export type ConvokedMad = z.infer<typeof ConvokedMadSchema>;

export const AnswerMadConvocationSchema = z.object({
  answer: z.enum(MAD_ANSWERS),
  note: z.string().trim().max(500).optional(),
});
export type AnswerMadConvocation = z.infer<typeof AnswerMadConvocationSchema>;
