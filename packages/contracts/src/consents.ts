import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';
import { ActChannelSchema, PaperRecordSchema } from './paper-or-register';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const CONSENT_FORM_KINDS = [
  'authorisation',
  'photo_release',
  'participation',
  'other',
] as const;
export const CONSENT_ANSWERS = ['accepted', 'refused'] as const;
/**
 * Who gave an answer: a guardian, the student of age, or `paper` (HYB-2: the slip signed on paper,
 * recorded by the office). Values are added, never renamed: clients tolerate unknown ones.
 */
export const CONSENT_RESPONDENT_ROLES = ['guardian', 'self', 'paper'] as const;

/**
 * The office records a slip signed on paper (HYB-2): the answer ticked, the date written on the
 * sheet, who signed it (the guardians, one or two, or the student of age: `self`).
 */
export const RecordPaperConsentSchema = z.object({
  answer: z.enum(CONSENT_ANSWERS),
  signedOn: DateSchema,
  signer: z.enum(['guardian', 'self']),
  guardianIds: z.array(idOf('user')).max(2).default([]),
});

/** A slip signed on paper as the register keeps it (HYB-2): who recorded it and what it says. */
export const ConsentPaperAnswerSchema = PaperRecordSchema.extend({
  signedOn: z.string(),
  signer: z.enum(['guardian', 'self']),
  /** The guardians who signed, by name (empty for the student of age). */
  guardianNames: z.array(z.string()),
});

/** Who may sign a student's slip (HYB-2), for the office recording it. */
export const ConsentPaperSignersSchema = z.object({
  studentIsAdult: z.boolean(),
  /** The guardians who may act for the student today. */
  guardians: z.array(z.object({ id: z.string(), displayName: z.string() })),
  /** Signatures an acceptance needs (two when the form needs both parents). */
  signaturesToAccept: z.number(),
});

export const CreateConsentFormSchema = z
  .object({
    kind: z.enum(CONSENT_FORM_KINDS),
    title: z.string().trim().min(3).max(200),
    body: z.string().trim().min(3).max(20000),
    deadline: DateSchema.optional(),
    /** The students it is about: whole classes, single students, or both. */
    audience: z.object({
      classGroupIds: z.array(idOf('classGroup')).max(100).default([]),
      studentIds: z.array(idOf('student')).max(2000).default([]),
    }),
    /** A new version of a form: the previous one is withdrawn and answered again. */
    previousFormId: idOf('consentForm').optional(),
    /** Also a communication to who has to answer (default), with its read receipt. */
    notify: z.boolean().default(true),
    /**
     * Every guardian must answer (both parents, for a decision of greater importance): the answer
     * stands once all accepted, or as soon as one refused. A student of age answers alone.
     */
    allGuardians: z.boolean().default(false),
  })
  .refine((v) => v.audience.classGroupIds.length + v.audience.studentIds.length > 0, {
    message: 'audience is empty',
    path: ['audience'],
  });

export const PublishedConsentFormSchema = z.object({
  id: z.string(),
  requestCount: z.number(),
  communicationId: z.string().nullable(),
});

export const AnswerConsentSchema = z.object({ answer: z.enum(CONSENT_ANSWERS) });

export const ConsentFormSchema = z.object({
  id: z.string(),
  kind: z.enum(CONSENT_FORM_KINDS),
  title: z.string(),
  body: z.string(),
  version: z.number(),
  previousFormId: z.string().nullable(),
  deadline: z.string().nullable(),
  /** Every guardian must answer (CON-1). */
  allGuardians: z.boolean().optional(),
  createdBy: z.string(),
  createdAt: z.string(),
  cancellation: CancellationSchema,
});

export const ConsentStatusSchema = z.object({
  form: ConsentFormSchema,
  byClass: z.array(
    z.object({
      classGroupId: z.string().nullable(),
      className: z.string().nullable(),
      total: z.number(),
      accepted: z.number(),
      refused: z.number(),
      pending: z.number(),
    }),
  ),
  students: z.array(
    z.object({
      requestId: z.string(),
      studentId: z.string(),
      givenName: z.string(),
      familyName: z.string(),
      classGroupId: z.string().nullable(),
      answer: z.enum(CONSENT_ANSWERS).nullable(),
      respondentRole: z.enum(CONSENT_RESPONDENT_ROLES).nullable(),
      respondedAt: z.string().nullable(),
      /** The standing answer was signed on paper (HYB-2): the slip as recorded; null = not. */
      paperAnswer: ConsentPaperAnswerSchema.nullable().optional(),
    }),
  ),
  /** Where the school takes the answers (HYB-2): `register`, `paper` or `both`. */
  answerChannel: ActChannelSchema.optional(),
});

export const MyConsentRequestSchema = z.object({
  requestId: z.string(),
  form: ConsentFormSchema,
  studentId: z.string(),
  studentName: z.string(),
  answer: z.enum(CONSENT_ANSWERS).nullable(),
  responseId: z.string().nullable(),
  respondedAt: z.string().nullable(),
  /** Whether I can answer now (deadline, standing form, no standing answer). */
  canAnswer: z.boolean(),
  /** A form for every guardian: my own answer while the others are awaited. */
  myAnswer: z.enum(CONSENT_ANSWERS).nullable().optional(),
  /** Who gave the standing answer (`paper`: the slip signed and handed in, HYB-2). */
  respondentRole: z.enum(CONSENT_RESPONDENT_ROLES).nullable().optional(),
  /** The school takes the answers only on the paper slip (HYB-2): the register does not ask. */
  answerOnPaper: z.boolean().optional(),
});

/** A form of the school with how its answers stand: the list of forms. */
export const ConsentFormSummarySchema = ConsentFormSchema.extend({
  total: z.number(),
  accepted: z.number(),
  refused: z.number(),
  pending: z.number(),
});

/** A form a student was asked, with the standing answer: who gave it and when. */
export const StudentConsentRequestSchema = z.object({
  requestId: z.string(),
  form: ConsentFormSchema,
  answer: z.enum(CONSENT_ANSWERS).nullable(),
  responseId: z.string().nullable(),
  respondentRole: z.enum(CONSENT_RESPONDENT_ROLES).nullable(),
  /** Who answered; for a slip signed on paper, the office that recorded it. */
  respondedByName: z.string().nullable(),
  respondedAt: z.string().nullable(),
  /** The standing answer was signed on paper (HYB-2); null = not. */
  paperAnswer: ConsentPaperAnswerSchema.nullable().optional(),
});

export type CreateConsentForm = z.infer<typeof CreateConsentFormSchema>;
export type PublishedConsentForm = z.infer<typeof PublishedConsentFormSchema>;
export type AnswerConsent = z.infer<typeof AnswerConsentSchema>;
export type ConsentForm = z.infer<typeof ConsentFormSchema>;
export type ConsentStatus = z.infer<typeof ConsentStatusSchema>;
export type MyConsentRequest = z.infer<typeof MyConsentRequestSchema>;
export type ConsentFormSummary = z.infer<typeof ConsentFormSummarySchema>;
export type StudentConsentRequest = z.infer<typeof StudentConsentRequestSchema>;
export type RecordPaperConsent = z.infer<typeof RecordPaperConsentSchema>;
export type ConsentPaperAnswer = z.infer<typeof ConsentPaperAnswerSchema>;
export type ConsentPaperSigners = z.infer<typeof ConsentPaperSignersSchema>;
