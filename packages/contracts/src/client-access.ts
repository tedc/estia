import { z } from 'zod';
import { ASSESSMENT_KINDS } from './agenda';
import { idOf } from './common';

/**
 * External tools (PRV-2): a browser app such as apps/verifica, apps/supplenze or apps/orario
 * enters the register with the teacher's access (OAuth 2, authorization code with PKCE, public
 * client the school registers). Repeats CLIENT_SCOPES, TOOL_KINDS and TOOL_SCOPES of the domain.
 */
export const CLIENT_SCOPES = [
  'assessments.read',
  'grade_proposals.write',
  'substitutions.read',
  'substitution_proposals.write',
  'timetable.read',
  'timetable_proposals.write',
] as const;

/** The tools of this repository; a client registered for one asks for its scopes only. */
export const TOOL_KINDS = ['assessment', 'substitutions', 'timetable'] as const;
export const TOOL_SCOPES: Record<
  (typeof TOOL_KINDS)[number],
  readonly (typeof CLIENT_SCOPES)[number][]
> = {
  assessment: ['assessments.read', 'grade_proposals.write'],
  substitutions: ['substitutions.read', 'substitution_proposals.write'],
  timetable: ['timetable.read', 'timetable_proposals.write'],
};

// ── The school's tools ────────────────────────────────────────────────────

export const ApiClientSchema = z.object({
  /** The OAuth `client_id`. */
  id: z.string(),
  name: z.string(),
  redirectUris: z.array(z.string()),
  scopes: z.array(z.enum(CLIENT_SCOPES)),
  archived: z.boolean(),
  createdAt: z.string(),
});
export const ApiClientListSchema = z.array(ApiClientSchema);

/** Registered by the presidenza: exact redirect addresses (https, or http on localhost). */
export const SaveApiClientSchema = z.object({
  name: z.string().trim().min(1).max(80),
  redirectUris: z.array(z.string().trim().min(1).max(500)).min(1).max(10),
  scopes: z
    .array(z.enum(CLIENT_SCOPES))
    .min(1)
    .refine((s) => new Set(s).size === s.length, 'each scope once'),
});

// ── Consent of the teacher ────────────────────────────────────────────────

/** What the consent page shows before the teacher agrees: the tool and what it may do. */
export const ClientConsentSchema = z.object({
  clientId: z.string(),
  name: z.string(),
  scopes: z.array(z.enum(CLIENT_SCOPES)),
});

/** The authorization request of RFC 6749 § 4.1.1, as the consent page passes it on. */
export const AuthorizeClientSchema = z.object({
  clientId: idOf('apiClient'),
  redirectUri: z.string().min(1).max(500),
  /** Space separated; empty = every scope the school allowed the tool. */
  scope: z.string().max(200).default(''),
  codeChallenge: z.string().regex(/^[A-Za-z0-9\-_]{43}$/, 'expected an S256 challenge'),
  codeChallengeMethod: z.literal('S256'),
});

export const AuthorizationCodeSchema = z.object({
  code: z.string(),
  redirectUri: z.string(),
  /** Seconds the code may be exchanged in. */
  expiresIn: z.number().int(),
});

/** RFC 6749 § 4.1.3 and RFC 7636 § 4.5: names as the standard writes them. */
export const TokenRequestSchema = z.object({
  grant_type: z.literal('authorization_code'),
  code: z.string().min(1).max(200),
  redirect_uri: z.string().min(1).max(500),
  client_id: idOf('apiClient'),
  code_verifier: z.string().min(43).max(128),
});

export const TokenResponseSchema = z.object({
  access_token: z.string(),
  token_type: z.literal('Bearer'),
  expires_in: z.number().int(),
  scope: z.string(),
});

export const CLIENT_GRANT_STATES = ['live', 'used', 'expired', 'revoked'] as const;

/** A teacher's access of a tool, for the teacher (their own) and the presidenza (all). */
export const ClientGrantSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  clientName: z.string(),
  userId: z.string(),
  scopes: z.array(z.enum(CLIENT_SCOPES)),
  createdAt: z.string(),
  expiresAt: z.string().nullable(),
  lastUsedAt: z.string().nullable(),
  /** `live` while the token works; `used` is not returned (a code exchanged is a live token). */
  state: z.enum(CLIENT_GRANT_STATES),
});
export const ClientGrantListSchema = z.array(ClientGrantSchema);

// ── What the tool reads and sends (Bearer token) ──────────────────────────

/**
 * Who the tool works for, so it can say «Collegato come …»: the person and the school, the
 * scopes and when the access ends. Names stay in the page of the tool, never in its files.
 */
export const ClientMeSchema = z.object({
  displayName: z.string(),
  schoolName: z.string(),
  clientName: z.string(),
  scopes: z.array(z.enum(CLIENT_SCOPES)),
  expiresAt: z.string(),
});

/** One of the teacher's assessments, with what the tool needs to show it. */
export const ClientAssessmentSchema = z.object({
  id: z.string(),
  classGroupId: z.string(),
  className: z.string(),
  studyGroupId: z.string().nullable(),
  subjectId: z.string(),
  subjectName: z.string(),
  date: z.string(),
  kind: z.enum(ASSESSMENT_KINDS),
  description: z.string(),
});
export const ClientAssessmentListSchema = z.array(ClientAssessmentSchema);

/** A student of the assessment: names only, kept by the tool only in the open page. */
export const ClientStudentSchema = z.object({
  id: z.string(),
  givenName: z.string(),
  familyName: z.string(),
});
export const ClientStudentListSchema = z.array(ClientStudentSchema);

/**
 * The school's choices a tool needs to propose grades (TOOL-4): the scale the register reads
 * them with (what «+» and «-» are worth) and whether the points of a proposal are kept.
 */
export const ClientGradingSchema = z.object({
  scale: z.object({
    min: z.number(),
    max: z.number(),
    plusValue: z.number(),
    minusValue: z.number(),
  }),
  keepPoints: z.boolean(),
});

export const ProposedGradeSchema = z.object({
  studentId: idOf('student'),
  /** As the teacher would write it: "7", "6+", "6½". Read with the school's scale. */
  written: z.string().trim().min(1).max(10),
  /** Points of the test, with their maximum: kept only if the school keeps them. */
  points: z.number().min(0).max(9999).optional(),
  maxPoints: z.number().positive().max(9999).optional(),
  comment: z.string().trim().max(2000).optional(),
});

export const CreateGradeProposalsSchema = z.object({
  proposals: z
    .array(ProposedGradeSchema)
    .min(1)
    .max(60)
    .refine((p) => new Set(p.map((x) => x.studentId)).size === p.length, 'each student once'),
});

export const CreatedProposalsSchema = z.object({ ids: z.array(z.string()) });

// ── Proposals in the register (teacher and presidenza) ────────────────────

export const PROPOSAL_STATES = ['pending', 'confirmed', 'discarded'] as const;

export const GradeProposalSchema = z.object({
  id: z.string(),
  assessmentId: z.string(),
  /** Of the assessment: the grade takes its class, subject and date. */
  classGroupId: z.string(),
  subjectId: z.string(),
  date: z.string(),
  studentId: z.string(),
  /** «Cognome Nome». */
  studentName: z.string(),
  written: z.string(),
  value: z.number(),
  comment: z.string().nullable(),
  /** Only for the teacher of the assessment and the presidenza; null if the school keeps none. */
  points: z.number().nullable(),
  maxPoints: z.number().nullable(),
  clientName: z.string(),
  proposedAt: z.string(),
  state: z.enum(PROPOSAL_STATES),
  gradeId: z.string().nullable(),
});
export const GradeProposalListSchema = z.array(GradeProposalSchema);

/** Confirm some (or every pending) proposal of an assessment: each becomes a grade. */
export const ConfirmGradeProposalsSchema = z.object({
  proposalIds: z.array(idOf('gradeProposal')).min(1).max(60).optional(),
  visibleToFamily: z.boolean().default(true),
  /** The weight of the grades, as when a grade is written by hand. */
  weight: z.number().min(0).max(10).default(1),
});

/** Confirm one proposal, with the teacher's own comment in place of the tool's if given. */
export const ConfirmGradeProposalSchema = z.object({
  comment: z.string().trim().max(2000).optional(),
  visibleToFamily: z.boolean().default(true),
  /** The weight of the grade, as when a grade is written by hand. */
  weight: z.number().min(0).max(10).default(1),
});

export const ConfirmedProposalsSchema = z.object({ gradeIds: z.array(z.string()) });

export type ApiClient = z.infer<typeof ApiClientSchema>;
export type SaveApiClient = z.infer<typeof SaveApiClientSchema>;
export type ClientConsent = z.infer<typeof ClientConsentSchema>;
export type AuthorizeClient = z.infer<typeof AuthorizeClientSchema>;
export type AuthorizationCode = z.infer<typeof AuthorizationCodeSchema>;
export type TokenRequest = z.infer<typeof TokenRequestSchema>;
export type TokenResponse = z.infer<typeof TokenResponseSchema>;
export type ClientGrant = z.infer<typeof ClientGrantSchema>;
export type ClientMe = z.infer<typeof ClientMeSchema>;
export type ClientAssessment = z.infer<typeof ClientAssessmentSchema>;
export type ClientStudent = z.infer<typeof ClientStudentSchema>;
export type ClientGrading = z.infer<typeof ClientGradingSchema>;
export type CreateGradeProposals = z.infer<typeof CreateGradeProposalsSchema>;
export type CreatedProposals = z.infer<typeof CreatedProposalsSchema>;
export type GradeProposal = z.infer<typeof GradeProposalSchema>;
export type ConfirmGradeProposals = z.infer<typeof ConfirmGradeProposalsSchema>;
export type ConfirmGradeProposal = z.infer<typeof ConfirmGradeProposalSchema>;
export type ConfirmedProposals = z.infer<typeof ConfirmedProposalsSchema>;
