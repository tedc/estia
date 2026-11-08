import type { BodyKind, DeliberationOutcome, VoteChoice, VotingMode } from './vocabulary';

/**
 * Deliberations of a collegial body: the quorum (numero legale) from the attendance, and the
 * outcome of an open or a secret vote.
 */

/**
 * How many members must be present: `half_plus_one` of the members in office (the absolute
 * majority, `floor(n / 2) + 1`), or `all` of them (a «collegio perfetto»).
 */
export type QuorumRule = 'half_plus_one' | 'all';

/**
 * The quorum by kind of body (D.Lgs. 297/1994, art. 37, c. 2: «la metà più uno dei componenti
 * in carica»). A parameter: a school may follow its own regulations.
 */
export const DEFAULT_QUORUM_RULES: Readonly<Record<BodyKind, QuorumRule>> = {
  class_council: 'half_plus_one',
  teachers_board: 'half_plus_one',
  department: 'half_plus_one',
  school_council: 'half_plus_one',
  executive_board: 'half_plus_one',
  guarantee_body: 'half_plus_one',
  committee: 'half_plus_one',
  glo: 'half_plus_one',
};

/**
 * The bodies whose register of deliberations every member of the staff reads; those of the
 * others (a class council, a GLO) only their members and the administration. Only the publicity
 * on the albo of the acts of the school council is law (D.Lgs. 297/1994, art. 43): the rest is a
 * choice of the school, this is the register's suggestion.
 */
export const DEFAULT_PUBLIC_REGISTER_KINDS: readonly BodyKind[] = [
  'teachers_board',
  'school_council',
  'executive_board',
];

/**
 * Whether the whole staff reads the register of a kind of body, with the school's choice. A GLO
 * never: its acts are about the disability of one student (D.I. 182/2020, GDPR art. 9).
 */
export function isPublicRegister(
  kind: BodyKind,
  publicKinds: readonly BodyKind[] = DEFAULT_PUBLIC_REGISTER_KINDS,
): boolean {
  return kind !== 'glo' && publicKinds.includes(kind);
}

/** The members needed for a valid meeting. */
export function quorumRequired(members: number, rule: QuorumRule): number {
  if (members <= 0) return 1;
  return rule === 'all' ? members : Math.floor(members / 2) + 1;
}

export interface Quorum {
  members: number;
  present: number;
  required: number;
  reached: boolean;
}

export function quorumOf(members: number, present: number, rule: QuorumRule): Quorum {
  const required = quorumRequired(members, rule);
  return { members, present, required, reached: members > 0 && present >= required };
}

/**
 * What a tie does: the chair's vote prevails (D.Lgs. 297/1994, art. 37, c. 3), or the motion
 * is rejected. A parameter.
 */
export type TieRule = 'chair_prevails' | 'rejected';
export const DEFAULT_TIE_RULE: TieRule = 'chair_prevails';

/**
 * How the body voted: by show of hands or roll call (`open`), or by ballot (`secret`, «a scrutinio
 * segreto»). When a vote must be secret is the body's regulations' call (votes about people): the
 * register records the choice of whoever writes the minutes. `VotingMode` is in the vocabulary.
 */

/**
 * In a secret vote, whether blank ballots count among the votes cast (so a motion needs more
 * favourable votes than contrary and blank ones together) or are left aside like abstentions.
 * A parameter of the school's regulations; invalid ballots never count.
 */
export type BlankBallotsRule = 'not_counted' | 'counted';
export const DEFAULT_BLANK_BALLOTS_RULE: BlankBallotsRule = 'not_counted';

export interface VoteInput {
  /** The members in office (convened) and those present. */
  members: number;
  present: number;
  votesFor: number;
  votesAgainst: number;
  abstentions: number;
  /** Needed only on a tie under `chair_prevails`, and never in a secret vote. */
  chairVote?: VoteChoice | null;
  quorumRule: QuorumRule;
  tieRule: TieRule;
  /** `open` when left out. */
  voting?: VotingMode;
  /** Secret vote only: blank and invalid ballots (schede bianche e nulle). */
  blankBallots?: number;
  invalidBallots?: number;
  /** Secret vote only: the school's rule on blank ballots, `not_counted` when left out. */
  blankBallotsRule?: BlankBallotsRule;
}

export type VoteOutcome =
  | {
      ok: true;
      outcome: DeliberationOutcome;
      tie: boolean;
      decidedByChair: boolean;
      quorum: Quorum;
    }
  | {
      ok: false;
      reason:
        | 'quorum_not_reached'
        | 'votes_exceed_present'
        | 'no_votes'
        | 'chair_vote_required'
        | 'chair_vote_not_allowed'
        | 'ballots_not_allowed';
      quorum: Quorum;
    };

/**
 * The outcome of an open vote: with the quorum, at most one vote per present member, approved by
 * the majority of the votes validly cast (abstentions are not cast: art. 37, c. 3). On a tie the
 * chair's vote prevails when the rule says so; an abstaining chair leaves the motion rejected.
 */
export function voteOutcome(input: VoteInput): VoteOutcome {
  const quorum = quorumOf(input.members, input.present, input.quorumRule);
  if (input.voting === 'secret') return secretVoteOutcome(input, quorum);
  if ((input.blankBallots ?? 0) > 0 || (input.invalidBallots ?? 0) > 0)
    return { ok: false, reason: 'ballots_not_allowed', quorum };
  if (!quorum.reached) return { ok: false, reason: 'quorum_not_reached', quorum };
  const voters = input.votesFor + input.votesAgainst + input.abstentions;
  if (voters > input.present) return { ok: false, reason: 'votes_exceed_present', quorum };
  if (voters === 0) return { ok: false, reason: 'no_votes', quorum };
  if (input.votesFor !== input.votesAgainst)
    return {
      ok: true,
      outcome: input.votesFor > input.votesAgainst ? 'approved' : 'rejected',
      tie: false,
      decidedByChair: false,
      quorum,
    };
  if (input.votesFor === 0 || input.tieRule === 'rejected')
    return {
      ok: true,
      outcome: 'rejected',
      tie: input.votesFor > 0,
      decidedByChair: false,
      quorum,
    };
  if (!input.chairVote) return { ok: false, reason: 'chair_vote_required', quorum };
  if (input.chairVote === 'abstain')
    return { ok: true, outcome: 'rejected', tie: true, decidedByChair: false, quorum };
  return {
    ok: true,
    outcome: input.chairVote === 'for' ? 'approved' : 'rejected',
    tie: true,
    decidedByChair: true,
    quorum,
  };
}

/**
 * The outcome of a secret vote: only the totals, blank and invalid ballots included, at most one
 * per present member. Nobody's vote is known, so the chair's cannot prevail: a tie rejects the
 * motion whatever the school's tie rule. Blank ballots count among the votes cast only when the
 * school's regulations say so; invalid ones never.
 */
function secretVoteOutcome(input: VoteInput, quorum: Quorum): VoteOutcome {
  if (input.chairVote) return { ok: false, reason: 'chair_vote_not_allowed', quorum };
  if (!quorum.reached) return { ok: false, reason: 'quorum_not_reached', quorum };
  const blank = input.blankBallots ?? 0;
  const voters =
    input.votesFor + input.votesAgainst + input.abstentions + blank + (input.invalidBallots ?? 0);
  if (voters > input.present) return { ok: false, reason: 'votes_exceed_present', quorum };
  if (voters === 0) return { ok: false, reason: 'no_votes', quorum };
  const against =
    input.votesAgainst +
    ((input.blankBallotsRule ?? DEFAULT_BLANK_BALLOTS_RULE) === 'counted' ? blank : 0);
  return {
    ok: true,
    outcome: input.votesFor > against ? 'approved' : 'rejected',
    tie: input.votesFor > 0 && input.votesFor === against,
    decidedByChair: false,
    quorum,
  };
}

/** How a deliberation is cited: «Delibera n. 3 del 15/05/2027». */
export function deliberationReference(number: number, date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-');
  return `Delibera n. ${number} del ${d}/${m}/${y}`;
}

/** The votes of a deliberation, as recorded in its line of the minutes or in its act. */
export interface DeliberationVotes {
  votesFor: number;
  votesAgainst: number;
  abstentions: number;
  /** `open` when left out. */
  voting?: VotingMode;
  blankBallots?: number;
  invalidBallots?: number;
}

/** «favorevoli 3, contrari 1, astenuti 0», with the ballots of a secret vote. */
function votesCounts(d: DeliberationVotes): string {
  const counts = `favorevoli ${d.votesFor}, contrari ${d.votesAgainst}, astenuti ${d.abstentions}`;
  return d.voting === 'secret'
    ? `${counts}, schede bianche ${d.blankBallots ?? 0}, schede nulle ${d.invalidBallots ?? 0}`
    : counts;
}

/**
 * The votes of a deliberation in its published act: «Favorevoli 3, contrari 1, astenuti 0.» for an
 * open vote, «A scrutinio segreto: favorevoli …, schede bianche …, schede nulle ….» for a secret one.
 */
export function deliberationVotesLine(d: DeliberationVotes): string {
  const counts = votesCounts(d);
  return d.voting === 'secret'
    ? `A scrutinio segreto: ${counts}.`
    : `${counts.charAt(0).toUpperCase()}${counts.slice(1)}.`;
}

/** The line of a deliberation in the draft minutes, under its agenda item. */
export function deliberationMinutesLine(
  d: DeliberationVotes & {
    number: number;
    meetingDate: string;
    title: string;
    outcome: DeliberationOutcome;
    decidedByChair: boolean;
  },
): string {
  const outcome = d.outcome === 'approved' ? 'approvata' : 'respinta';
  const reference = deliberationReference(d.number, d.meetingDate);
  if (d.voting === 'secret')
    return `${reference}: «${d.title}», ${outcome} a scrutinio segreto (${votesCounts(d)}).`;
  const tie = d.decidedByChair ? '; parità, prevale il voto del presidente' : '';
  return `${reference}: «${d.title}», ${outcome} (${votesCounts(d)}${tie}).`;
}
