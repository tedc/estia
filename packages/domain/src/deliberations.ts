import type { BodyKind, DeliberationOutcome, VoteChoice } from './vocabulary';

/**
 * Deliberations of a collegial body: the quorum (numero legale) from the attendance, and the
 * outcome of an open vote.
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

export interface VoteInput {
  /** The members in office (convened) and those present. */
  members: number;
  present: number;
  votesFor: number;
  votesAgainst: number;
  abstentions: number;
  /** Needed only on a tie under `chair_prevails`. */
  chairVote?: VoteChoice | null;
  quorumRule: QuorumRule;
  tieRule: TieRule;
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
      reason: 'quorum_not_reached' | 'votes_exceed_present' | 'no_votes' | 'chair_vote_required';
      quorum: Quorum;
    };

/**
 * The outcome of an open vote: with the quorum, at most one vote per present member, approved by
 * the majority of the votes validly cast (abstentions are not cast: art. 37, c. 3). On a tie the
 * chair's vote prevails when the rule says so; an abstaining chair leaves the motion rejected.
 */
export function voteOutcome(input: VoteInput): VoteOutcome {
  const quorum = quorumOf(input.members, input.present, input.quorumRule);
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

/** How a deliberation is cited: «Delibera n. 3 del 15/05/2027». */
export function deliberationReference(number: number, date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-');
  return `Delibera n. ${number} del ${d}/${m}/${y}`;
}

/** The line of a deliberation in the draft minutes, under its agenda item. */
export function deliberationMinutesLine(d: {
  number: number;
  meetingDate: string;
  title: string;
  outcome: DeliberationOutcome;
  votesFor: number;
  votesAgainst: number;
  abstentions: number;
  decidedByChair: boolean;
}): string {
  const outcome = d.outcome === 'approved' ? 'approvata' : 'respinta';
  const tie = d.decidedByChair ? '; parità, prevale il voto del presidente' : '';
  return `${deliberationReference(d.number, d.meetingDate)}: «${d.title}», ${outcome} (favorevoli ${d.votesFor}, contrari ${d.votesAgainst}, astenuti ${d.abstentions}${tie}).`;
}
