import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const CONSENT_FORM_KINDS = [
  'authorisation',
  'photo_release',
  'participation',
  'other',
] as const;
export const CONSENT_ANSWERS = ['accepted', 'refused'] as const;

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
      respondentRole: z.enum(['guardian', 'self']).nullable(),
      respondedAt: z.string().nullable(),
    }),
  ),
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
  respondentRole: z.enum(['guardian', 'self']).nullable(),
  respondedByName: z.string().nullable(),
  respondedAt: z.string().nullable(),
});

export type CreateConsentForm = z.infer<typeof CreateConsentFormSchema>;
export type PublishedConsentForm = z.infer<typeof PublishedConsentFormSchema>;
export type AnswerConsent = z.infer<typeof AnswerConsentSchema>;
export type ConsentForm = z.infer<typeof ConsentFormSchema>;
export type ConsentStatus = z.infer<typeof ConsentStatusSchema>;
export type MyConsentRequest = z.infer<typeof MyConsentRequestSchema>;
export type ConsentFormSummary = z.infer<typeof ConsentFormSummarySchema>;
export type StudentConsentRequest = z.infer<typeof StudentConsentRequestSchema>;
