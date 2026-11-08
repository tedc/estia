import { describe, expect, it } from 'vitest';
import { meetingMinutesDraft } from './bodies';
import {
  DEFAULT_PUBLIC_REGISTER_KINDS,
  deliberationMinutesLine,
  deliberationReference,
  deliberationVotesLine,
  isPublicRegister,
  quorumOf,
  quorumRequired,
  voteOutcome,
} from './deliberations';

const base = {
  members: 10,
  present: 6,
  votesFor: 4,
  votesAgainst: 1,
  abstentions: 1,
  quorumRule: 'half_plus_one' as const,
  tieRule: 'chair_prevails' as const,
};

describe('quorum', () => {
  it('is half plus one of the members in office, or all of them', () => {
    expect(quorumRequired(10, 'half_plus_one')).toBe(6);
    expect(quorumRequired(7, 'half_plus_one')).toBe(4);
    expect(quorumRequired(7, 'all')).toBe(7);
    expect(quorumOf(10, 5, 'half_plus_one').reached).toBe(false);
    expect(quorumOf(0, 0, 'half_plus_one').reached).toBe(false);
  });
});

describe('voteOutcome', () => {
  it('approves by the majority of the votes cast, abstentions aside', () => {
    expect(voteOutcome(base)).toMatchObject({ ok: true, outcome: 'approved', tie: false });
    expect(voteOutcome({ ...base, votesFor: 1, votesAgainst: 2, abstentions: 3 })).toMatchObject({
      ok: true,
      outcome: 'rejected',
    });
  });

  it('refuses without the quorum, with more voters than present, or with no vote', () => {
    expect(voteOutcome({ ...base, present: 5 })).toMatchObject({ reason: 'quorum_not_reached' });
    expect(voteOutcome({ ...base, votesFor: 6 })).toMatchObject({ reason: 'votes_exceed_present' });
    expect(voteOutcome({ ...base, votesFor: 0, votesAgainst: 0, abstentions: 0 })).toMatchObject({
      reason: 'no_votes',
    });
  });

  it('on a tie lets the chair prevail, when the rule says so', () => {
    const tie = { ...base, votesFor: 3, votesAgainst: 3, abstentions: 0 };
    expect(voteOutcome(tie)).toMatchObject({ ok: false, reason: 'chair_vote_required' });
    expect(voteOutcome({ ...tie, chairVote: 'for' })).toMatchObject({
      outcome: 'approved',
      decidedByChair: true,
    });
    expect(voteOutcome({ ...tie, chairVote: 'against' })).toMatchObject({ outcome: 'rejected' });
    expect(voteOutcome({ ...tie, chairVote: 'abstain' })).toMatchObject({
      outcome: 'rejected',
      decidedByChair: false,
    });
    expect(voteOutcome({ ...tie, tieRule: 'rejected' })).toMatchObject({ outcome: 'rejected' });
    expect(voteOutcome({ ...base, votesFor: 0, votesAgainst: 0, abstentions: 6 })).toMatchObject({
      outcome: 'rejected',
      tie: false,
    });
  });
});

describe('voteOutcome, secret vote', () => {
  const secret = {
    ...base,
    voting: 'secret' as const,
    abstentions: 0,
    blankBallots: 1,
    invalidBallots: 0,
  };

  it('counts the ballots among the voters, at most one per present member', () => {
    expect(voteOutcome(secret)).toMatchObject({ ok: true, outcome: 'approved', tie: false });
    expect(voteOutcome({ ...secret, invalidBallots: 1 })).toMatchObject({
      reason: 'votes_exceed_present',
    });
    expect(
      voteOutcome({ ...secret, votesFor: 0, votesAgainst: 0, abstentions: 0, blankBallots: 0 }),
    ).toMatchObject({ reason: 'no_votes' });
    expect(voteOutcome({ ...secret, present: 5 })).toMatchObject({ reason: 'quorum_not_reached' });
  });

  it('has no chair casting vote: a tie is rejected whatever the tie rule', () => {
    const tie = { ...secret, votesFor: 2, votesAgainst: 2, abstentions: 1, blankBallots: 0 };
    expect(voteOutcome({ ...tie, chairVote: 'for' })).toMatchObject({
      ok: false,
      reason: 'chair_vote_not_allowed',
    });
    expect(voteOutcome(tie)).toMatchObject({
      ok: true,
      outcome: 'rejected',
      tie: true,
      decidedByChair: false,
    });
    expect(voteOutcome({ ...tie, tieRule: 'rejected' })).toMatchObject({ outcome: 'rejected' });
  });

  it('counts blank ballots against only by the school rule', () => {
    const blank = { ...secret, votesFor: 3, votesAgainst: 1, abstentions: 0, blankBallots: 2 };
    expect(voteOutcome(blank)).toMatchObject({ outcome: 'approved' });
    expect(voteOutcome({ ...blank, blankBallotsRule: 'not_counted' })).toMatchObject({
      outcome: 'approved',
    });
    expect(voteOutcome({ ...blank, blankBallotsRule: 'counted' })).toMatchObject({
      outcome: 'rejected',
      tie: true,
    });
  });

  it('refuses blank or invalid ballots in an open vote', () => {
    expect(voteOutcome({ ...base, blankBallots: 1 })).toMatchObject({
      reason: 'ballots_not_allowed',
    });
    expect(voteOutcome({ ...base, voting: 'open', invalidBallots: 1 })).toMatchObject({
      reason: 'ballots_not_allowed',
    });
  });
});

describe('citations', () => {
  it('cites a deliberation and puts it under its agenda item in the minutes', () => {
    expect(deliberationReference(3, '2027-05-15')).toBe('Delibera n. 3 del 15/05/2027');
    expect(
      deliberationMinutesLine({
        number: 2,
        meetingDate: '2027-05-15',
        title: 'Deroghe',
        outcome: 'approved',
        votesFor: 3,
        votesAgainst: 3,
        abstentions: 0,
        decidedByChair: true,
      }),
    ).toBe(
      'Delibera n. 2 del 15/05/2027: «Deroghe», approvata (favorevoli 3, contrari 3, astenuti 0; parità, prevale il voto del presidente).',
    );
    expect(
      deliberationMinutesLine({
        number: 4,
        meetingDate: '2027-05-15',
        title: 'Comitato di valutazione',
        outcome: 'approved',
        votesFor: 3,
        votesAgainst: 1,
        abstentions: 0,
        decidedByChair: false,
        voting: 'secret',
        blankBallots: 1,
        invalidBallots: 0,
      }),
    ).toBe(
      'Delibera n. 4 del 15/05/2027: «Comitato di valutazione», approvata a scrutinio segreto (favorevoli 3, contrari 1, astenuti 0, schede bianche 1, schede nulle 0).',
    );
    const text = meetingMinutesDraft({
      bodyName: 'Collegio dei docenti',
      scheduledAt: '2027-05-15T15:00:00Z',
      place: 'Aula magna',
      present: ['A'],
      absent: [],
      agenda: ['Libri di testo', 'Varie'],
      deliberations: [{ position: 1, line: 'Delibera n. 1: approvata (10 favorevoli).' }],
    });
    expect(text).toContain('Punto 1: Libri di testo\n\nDelibera n. 1: approvata (10 favorevoli).');
    expect(text).not.toContain('Punto 2: Varie\n\nDelibera');
  });
});

describe('deliberationVotesLine', () => {
  it('writes the votes of the act, with the ballots of a secret vote', () => {
    expect(deliberationVotesLine({ votesFor: 10, votesAgainst: 2, abstentions: 1 })).toBe(
      'Favorevoli 10, contrari 2, astenuti 1.',
    );
    expect(
      deliberationVotesLine({
        votesFor: 3,
        votesAgainst: 1,
        abstentions: 0,
        voting: 'secret',
        blankBallots: 1,
        invalidBallots: 0,
      }),
    ).toBe(
      'A scrutinio segreto: favorevoli 3, contrari 1, astenuti 0, schede bianche 1, schede nulle 0.',
    );
  });
});

describe('isPublicRegister', () => {
  it('opens to the staff the boards and the councils by default', () => {
    expect([...DEFAULT_PUBLIC_REGISTER_KINDS].sort()).toEqual([
      'executive_board',
      'school_council',
      'teachers_board',
    ]);
    expect(isPublicRegister('teachers_board')).toBe(true);
    expect(isPublicRegister('class_council')).toBe(false);
  });

  it('follows the choice of the school', () => {
    expect(isPublicRegister('teachers_board', ['school_council'])).toBe(false);
    expect(isPublicRegister('school_council', ['school_council'])).toBe(true);
    expect(isPublicRegister('department', ['department', 'class_council'])).toBe(true);
    expect(isPublicRegister('school_council', [])).toBe(false);
  });

  it('never opens the register of a GLO to the whole staff', () => {
    expect(isPublicRegister('glo', ['glo', 'teachers_board'])).toBe(false);
  });
});
