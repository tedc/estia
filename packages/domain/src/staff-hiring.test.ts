import { describe, expect, it } from 'vitest';
import {
  checkConvocationAnswer,
  checkHiringPost,
  convocationDeadline,
  convocationState,
  DEFAULT_HIRING_RULES,
  hiringContractOf,
  nextCandidates,
  normalizeRanking,
  readRankingFile,
  readRankingRow,
} from './staff-hiring';

const row = (over: Record<string, string> = {}) => ({
  graduatoria: 'A-12',
  fascia: '1',
  posizione: '1',
  cognome: 'Verdi',
  nome: 'Giulia',
  codice_fiscale: 'VRDGLI85M41H501Z',
  email: 'Giulia.Verdi@example.test',
  ...over,
});

describe('ranking files', () => {
  it('reads a ranking code as written', () => {
    expect(normalizeRanking('a12')).toBe('A-12');
    expect(normalizeRanking('A 12')).toBe('A-12');
    expect(normalizeRanking('b020')).toBe('B-020');
    expect(normalizeRanking('adss')).toBe('ADSS');
    expect(normalizeRanking('cs')).toBe('CS');
    expect(normalizeRanking('')).toBeNull();
    expect(normalizeRanking('A/12')).toBeNull();
  });

  it('reads a line with band in figures or words, the score with a comma', () => {
    const r = readRankingRow(row({ fascia: 'II', punteggio: '48,5' }));
    expect(r).toEqual({
      ok: true,
      value: {
        ranking: 'A-12',
        band: 2,
        position: 1,
        score: 48.5,
        familyName: 'Verdi',
        givenName: 'Giulia',
        taxCode: 'VRDGLI85M41H501Z',
        email: 'giulia.verdi@example.test',
      },
    });
  });

  it('says every problem of a wrong line', () => {
    const r = readRankingRow(row({ fascia: '4', posizione: '0', email: 'x', codice_fiscale: '1' }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors).toHaveLength(4);
  });

  it('refuses two aspirants in one place and one person twice in a ranking', () => {
    const { rows, errors } = readRankingFile([
      row(),
      row({ codice_fiscale: 'BNCLRA80A41H501K' }),
      row({ posizione: '2' }),
      row({ graduatoria: 'A-11', posizione: '2' }),
    ]);
    expect(rows).toHaveLength(2);
    expect(errors.map((e) => e.line)).toEqual([3, 4]);
  });
});

describe('nextCandidates', () => {
  const entries = [
    { id: 'e3', band: 2, position: 1, taxCode: 'C' },
    { id: 'e1', band: 1, position: 2, taxCode: 'B' },
    { id: 'e0', band: 1, position: 1, taxCode: 'A' },
    { id: 'e4', band: 3, position: 1, taxCode: 'D' },
  ];
  const none = {
    convoked: new Set<string>(),
    refused: new Set<string>(),
    employed: new Set<string>(),
  };

  it('goes by band, then position, as many as the school convokes at once', () => {
    expect(nextCandidates(entries, none, DEFAULT_HIRING_RULES).map((e) => e.id)).toEqual(['e0']);
    expect(
      nextCandidates(entries, none, { ...DEFAULT_HIRING_RULES, convokeCount: 3 }).map((e) => e.id),
    ).toEqual(['e0', 'e1', 'e3']);
    expect(nextCandidates(entries, none, DEFAULT_HIRING_RULES, 2).map((e) => e.id)).toEqual([
      'e0',
      'e1',
    ]);
  });

  it('skips who was convoked, who refused and who works here, as the school chooses', () => {
    const skip = { convoked: new Set(['e0']), refused: new Set(['B']), employed: new Set(['C']) };
    expect(nextCandidates(entries, skip, DEFAULT_HIRING_RULES, 4).map((e) => e.id)).toEqual(['e4']);
    expect(
      nextCandidates(
        entries,
        skip,
        { ...DEFAULT_HIRING_RULES, excludeRefusals: false, offerToEmployed: true },
        4,
      ).map((e) => e.id),
    ).toEqual(['e1', 'e3', 'e4']);
  });
});

describe('convocations', () => {
  const sent = new Date('2026-11-09T10:00:00+01:00');
  const respondBy = convocationDeadline(sent, 24);

  it('has a deadline in hours and a state', () => {
    expect(respondBy.toISOString()).toBe('2026-11-10T09:00:00.000Z');
    const c = { answer: null, respondBy, cancelledAt: null };
    expect(convocationState(c, sent)).toBe('pending');
    expect(convocationState(c, new Date('2026-11-10T11:00:00+01:00'))).toBe('expired');
    expect(convocationState({ ...c, answer: 'refused' }, sent)).toBe('refused');
    expect(convocationState({ ...c, cancelledAt: sent }, sent)).toBe('withdrawn');
  });

  it('takes an answer once; an acceptance on time and on a post still free', () => {
    const base = { postCancelled: false, postFilled: false } as const;
    expect(checkConvocationAnswer({ ...base, state: 'pending', answer: 'accepted' })).toEqual({
      ok: true,
    });
    expect(checkConvocationAnswer({ ...base, state: 'expired', answer: 'accepted' })).toEqual({
      ok: false,
      reason: 'deadline_passed',
    });
    expect(checkConvocationAnswer({ ...base, state: 'expired', answer: 'refused' })).toEqual({
      ok: true,
    });
    expect(
      checkConvocationAnswer({ ...base, postFilled: true, state: 'pending', answer: 'accepted' }),
    ).toEqual({ ok: false, reason: 'post_filled' });
    expect(checkConvocationAnswer({ ...base, state: 'refused', answer: 'accepted' })).toEqual({
      ok: false,
      reason: 'already_answered',
    });
    expect(
      checkConvocationAnswer({ ...base, postCancelled: true, state: 'pending', answer: 'refused' }),
    ).toEqual({ ok: false, reason: 'post_closed' });
    expect(checkConvocationAnswer({ ...base, state: 'withdrawn', answer: 'refused' })).toEqual({
      ok: false,
      reason: 'convocation_withdrawn',
    });
  });
});

describe('posts and contracts', () => {
  it('checks dates and weekly hours', () => {
    const post = { startsOn: '2026-11-10', endsOn: '2026-12-20', weeklyMinutes: 1080 };
    expect(checkHiringPost(post)).toEqual({ ok: true });
    expect(checkHiringPost({ ...post, endsOn: '2026-11-01' })).toEqual({
      ok: false,
      reason: 'dates_out_of_order',
    });
    expect(checkHiringPost({ ...post, weeklyMinutes: 30 })).toEqual({
      ok: false,
      reason: 'weekly_minutes_out_of_range',
    });
  });

  it('records the qualification, and the classe di concorso for a teacher', () => {
    expect(hiringContractOf({ role: 'teacher', ranking: 'A-12' })).toEqual({
      qualification: 'teacher',
      competitionClass: 'A-12',
    });
    expect(hiringContractOf({ role: 'admin_assistant_staff', ranking: 'AA' })).toEqual({
      qualification: 'admin_assistant',
      competitionClass: null,
    });
  });
});
