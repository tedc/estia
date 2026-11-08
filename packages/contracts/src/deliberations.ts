import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const DELIBERATION_OUTCOMES = ['approved', 'rejected'] as const;
export const DELIBERATION_LINK_KINDS = [
  'justification',
  'standing_permission',
  'textbook_adoption',
  'assessment_limits',
  'textbook_cap_motivation',
] as const;
export const VOTE_CHOICES = ['for', 'against', 'abstain'] as const;
/** `open`: by show of hands; `secret`: by ballot, only the totals (DEL-1). */
export const VOTING_MODES = ['open', 'secret'] as const;

const Votes = z.number().int().min(0).max(1000);

/** A deliberation on an item of the meeting's agenda, with the vote. */
export const RecordDeliberationSchema = z.object({
  agendaItemId: idOf('agendaItem'),
  title: z.string().trim().min(3).max(300),
  text: z.string().trim().min(10).max(100_000),
  /** `open` when left out. A secret vote records only the totals, and no chair's vote. */
  voting: z.enum(VOTING_MODES).optional(),
  votesFor: Votes,
  votesAgainst: Votes,
  abstentions: Votes,
  /** Secret vote only: blank and invalid ballots (schede bianche e nulle). */
  blankBallots: Votes.optional(),
  invalidBallots: Votes.optional(),
  /**
   * How the chair voted: needed on a tie in an open vote, when the chair's vote prevails. Refused
   * in a secret vote (`chair_vote_not_allowed`).
   */
  chairVote: z.enum(VOTE_CHOICES).optional(),
});

export const RecordedDeliberationSchema = z.object({
  id: z.string(),
  number: z.number(),
  outcome: z.enum(DELIBERATION_OUTCOMES),
  /** How it is cited, e.g. «Delibera n. 3 del 15/05/2027». */
  reference: z.string(),
});

export const DeliberationLinkSchema = z.object({
  id: z.string(),
  kind: z.enum(DELIBERATION_LINK_KINDS),
  targetId: z.string(),
  createdBy: z.string(),
  createdAt: z.string(),
});

export const DeliberationSchema = z.object({
  id: z.string(),
  bodyId: z.string(),
  schoolYearId: z.string(),
  meetingId: z.string(),
  meetingDate: z.string(),
  agendaItemId: z.string(),
  agendaPosition: z.number(),
  number: z.number(),
  reference: z.string(),
  title: z.string(),
  text: z.string(),
  membersCount: z.number(),
  presentCount: z.number(),
  votesFor: z.number(),
  votesAgainst: z.number(),
  abstentions: z.number(),
  voting: z.enum(VOTING_MODES),
  /** Always 0 in an open vote. */
  blankBallots: z.number(),
  invalidBallots: z.number(),
  chairVote: z.enum(VOTE_CHOICES).nullable(),
  decidedByChair: z.boolean(),
  outcome: z.enum(DELIBERATION_OUTCOMES),
  /** Filled when reading one deliberation; empty in the register. */
  links: z.array(DeliberationLinkSchema),
  cancellation: CancellationSchema,
});

/** The limits on assessments, changed by the presidenza citing the deliberation. */
export const SetAssessmentLimitsSchema = z.object({
  maxPerDay: z.number().int().min(1).max(10),
  /** `null`: no weekly limit. */
  maxPerWeek: z.number().int().min(1).max(30).nullable(),
  deliberationId: idOf('deliberation'),
});

/** The limits on assessments in force, with the deliberation they were last set by. */
export const AssessmentLimitsSchema = z.object({
  maxPerDay: z.number(),
  maxPerWeek: z.number().nullable(),
  /** `null`: never set, the defaults of the registro apply. */
  deliberation: z.object({ id: z.string(), reference: z.string(), title: z.string() }).nullable(),
});

export type RecordDeliberation = z.infer<typeof RecordDeliberationSchema>;
export type RecordedDeliberation = z.infer<typeof RecordedDeliberationSchema>;
export type DeliberationLink = z.infer<typeof DeliberationLinkSchema>;
export type Deliberation = z.infer<typeof DeliberationSchema>;
export type SetAssessmentLimits = z.infer<typeof SetAssessmentLimitsSchema>;
export type AssessmentLimits = z.infer<typeof AssessmentLimitsSchema>;
