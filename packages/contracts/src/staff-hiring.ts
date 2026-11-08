import { z } from 'zod';
import { DateSchema, idOf } from './common';
import { EMPLOYMENT_KINDS } from './staff-records';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const HIRING_ROLES = [
  'teacher',
  'technical_assistant',
  'school_assistant',
  'admin_assistant_students',
  'admin_assistant_staff',
] as const;
export const HIRING_ANSWERS = ['accepted', 'refused'] as const;
export const CONVOCATION_STATES = [
  'pending',
  'expired',
  'accepted',
  'refused',
  'withdrawn',
] as const;
export const CONVOCATION_MAIL_STATUSES = ['pending', 'sent', 'failed'] as const;
export const HIRING_POST_STATUSES = ['open', 'filled', 'cancelled'] as const;

/**
 * A file of graduatorie d'istituto (PERS-9): header `graduatoria;fascia;posizione;cognome;nome;
 * codice_fiscale;email` and optionally `punteggio`. A ranking in the file replaces the one the
 * school had (the old entries are cancelled, never deleted); the other rankings stay.
 */
export const HiringImportRequestSchema = z.object({
  csv: z.string().min(1).max(5_000_000),
});
export type HiringImportRequest = z.infer<typeof HiringImportRequestSchema>;

export const HiringImportPreviewSchema = z.object({
  missingColumns: z.array(z.string()),
  rows: z.number(),
  valid: z.number(),
  errors: z.array(z.object({ line: z.number(), messages: z.array(z.string()) })),
  /** The rankings in the file, with how many entries each brings and replaces. */
  rankings: z.array(z.object({ ranking: z.string(), entries: z.number(), replaces: z.number() })),
});
export type HiringImportPreview = z.infer<typeof HiringImportPreviewSchema>;

export const HiringImportResultSchema = z.object({
  created: z.number(),
  replaced: z.number(),
  rankings: z.array(z.string()),
});
export type HiringImportResult = z.infer<typeof HiringImportResultSchema>;

export const HiringRankingSchema = z.object({
  ranking: z.string(),
  entries: z.number(),
  importedAt: z.string(),
});
export type HiringRanking = z.infer<typeof HiringRankingSchema>;

export const HiringRankingEntrySchema = z.object({
  id: z.string(),
  ranking: z.string(),
  band: z.number(),
  position: z.number(),
  score: z.number().nullable(),
  familyName: z.string(),
  givenName: z.string(),
  taxCode: z.string(),
  email: z.string(),
});
export type HiringRankingEntry = z.infer<typeof HiringRankingEntrySchema>;

export const CreateHiringPostSchema = z
  .object({
    /** The ranking the aspirants come from: «A-12», «CS». */
    ranking: z.string().trim().min(1).max(20),
    role: z.enum(HIRING_ROLES),
    employmentKind: z.enum(EMPLOYMENT_KINDS).default('short_term'),
    weeklyMinutes: z.number().int().min(60).max(3000),
    startsOn: DateSchema,
    endsOn: DateSchema,
    /** Why the post is open, for the office only: never in the e-mail to the aspirants. */
    reason: z.string().trim().min(3).max(500),
    campusId: idOf('campus').optional(),
    /** The cattedra: classes and subjects the teacher takes once hired. */
    classes: z
      .array(z.object({ classGroupId: idOf('classGroup'), subjectId: idOf('subject') }))
      .max(30)
      .default([]),
  })
  .refine((v) => v.startsOn <= v.endsOn, { message: 'startsOn after endsOn', path: ['endsOn'] });
export type CreateHiringPost = z.input<typeof CreateHiringPostSchema>;

export const HiringConvocationSchema = z.object({
  id: z.string(),
  entryId: z.string(),
  displayName: z.string(),
  band: z.number(),
  position: z.number(),
  email: z.string(),
  convokedAt: z.string(),
  respondBy: z.string(),
  state: z.enum(CONVOCATION_STATES),
  mail: z.enum(CONVOCATION_MAIL_STATUSES),
  answeredAt: z.string().nullable(),
  answerNote: z.string().nullable(),
  /** Once accepted: the account, the contract in the personal file, the protocol of it. */
  userId: z.string().nullable(),
  contractId: z.string().nullable(),
  protocolSignature: z.string().nullable(),
});
export type HiringConvocation = z.infer<typeof HiringConvocationSchema>;

export const HiringPostSchema = z.object({
  id: z.string(),
  ranking: z.string(),
  role: z.enum(HIRING_ROLES),
  employmentKind: z.enum(EMPLOYMENT_KINDS),
  weeklyMinutes: z.number(),
  startsOn: z.string(),
  endsOn: z.string(),
  reason: z.string(),
  campusId: z.string().nullable(),
  classes: z.array(z.object({ classGroupId: z.string(), subjectId: z.string() })),
  status: z.enum(HIRING_POST_STATUSES),
  createdAt: z.string(),
  cancellationReason: z.string().nullable(),
  convocations: z.array(HiringConvocationSchema),
});
export type HiringPost = z.infer<typeof HiringPostSchema>;

/** Convokes the next aspirants of the post's ranking: the school's number unless `count`. */
export const ConvokeRequestSchema = z.object({
  count: z.number().int().min(1).max(20).optional(),
});
export type ConvokeRequest = z.infer<typeof ConvokeRequestSchema>;

export const ConvokeResultSchema = z.object({
  ids: z.array(z.string()),
  respondBy: z.string(),
});
export type ConvokeResult = z.infer<typeof ConvokeResultSchema>;

/** The answer of the aspirant, as the office received it (e-mail, PEC, phone, at the desk). */
export const ConvocationAnswerSchema = z.object({
  answer: z.enum(HIRING_ANSWERS),
  note: z.string().trim().max(500).optional(),
});
export type ConvocationAnswer = z.infer<typeof ConvocationAnswerSchema>;

export const ConvocationAnswerResultSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  contractId: z.string().nullable(),
  protocolSignature: z.string().nullable(),
  /** An invitation to choose the password went in the outbox. */
  invited: z.boolean(),
  teachings: z.number(),
});
export type ConvocationAnswerResult = z.infer<typeof ConvocationAnswerResultSchema>;
