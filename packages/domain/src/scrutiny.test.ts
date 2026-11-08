import { describe, expect, it } from 'vitest';
import {
  checkJudgementScale,
  creditBand,
  creditFor,
  DEFAULT_RELIGION_JUDGEMENT_SCALE,
  judgementInScale,
  proposeGrade,
  recomputeProposal,
  religionJudgementKind,
  scrutinyAverage,
} from './scrutiny';

describe('religion judgements (SCR-2)', () => {
  it('go to who attends IRC or the alternative activity, never to the others', () => {
    expect(religionJudgementKind('catholic_religion')).toBe('catholic_religion');
    expect(religionJudgementKind('alternative_activity')).toBe('alternative_activity');
    for (const choice of ['assisted_study', 'unassisted_study', 'leave_school'] as const)
      expect(religionJudgementKind(choice)).toBeNull();
    expect(religionJudgementKind(null)).toBeNull();
  });

  it('are a voice of the school’s scale, spelt as the scale spells it', () => {
    expect(judgementInScale(DEFAULT_RELIGION_JUDGEMENT_SCALE, ' Buono ')).toBe('buono');
    expect(judgementInScale(DEFAULT_RELIGION_JUDGEMENT_SCALE, '8')).toBeNull();
    expect(judgementInScale(DEFAULT_RELIGION_JUDGEMENT_SCALE, '  ')).toBeNull();
    // Another school, another scale: «discreto» is not one of its voices.
    const other = ['non sufficiente', 'sufficiente', 'buono', 'molto', 'moltissimo'];
    expect(judgementInScale(other, 'discreto')).toBeNull();
    expect(judgementInScale(other, 'Moltissimo')).toBe('moltissimo');
  });

  it('come from a scale of at least two voices, none repeated', () => {
    expect(checkJudgementScale([' sì ', 'no', ''])).toEqual({ ok: true, scale: ['sì', 'no'] });
    expect(checkJudgementScale(['ottimo'])).toEqual({ ok: false, reason: 'too_few' });
    expect(checkJudgementScale(['buono', 'Buono'])).toEqual({
      ok: false,
      reason: 'duplicate',
      voice: 'Buono',
    });
    expect(checkJudgementScale(DEFAULT_RELIGION_JUDGEMENT_SCALE)).toMatchObject({ ok: true });
  });
});

describe('proposeGrade', () => {
  it.each([
    [6.49, 0.5, 6],
    [6.5, 0.5, 7],
    [6.75, 0.5, 7],
    [6.6, 0.7, 6],
    [6.7, 0.7, 7],
    [6.99, 1, 6],
    [7, 0.5, 7],
    [9.6, 0.5, 10],
    [0.4, 0.5, 1],
  ])('average %d with threshold %d proposes %i', (average, threshold, grade) => {
    expect(proposeGrade(average, threshold)).toBe(grade);
  });

  it('proposes nothing without grades', () => {
    expect(proposeGrade(null, 0.5)).toBeNull();
  });

  it('refuses a threshold outside (0, 1]', () => {
    expect(() => proposeGrade(6, 0)).toThrow(RangeError);
    expect(() => proposeGrade(6, 1.5)).toThrow(RangeError);
  });
});

describe('scrutinyAverage', () => {
  it('is the plain mean, behaviour included by the caller', () => {
    expect(scrutinyAverage([6, 7, 8, 9])).toBe(7.5);
    expect(scrutinyAverage([])).toBeNull();
  });
});

// D.Lgs. 62/2017, Allegato A, row by row.
describe('creditBand (Allegato A)', () => {
  const rows: [string, number][] = [
    ['M < 6', 5.9],
    ['M = 6', 6],
    ['6 < M ≤ 7', 6.01],
    ['6 < M ≤ 7', 7],
    ['7 < M ≤ 8', 7.01],
    ['7 < M ≤ 8', 8],
    ['8 < M ≤ 9', 8.01],
    ['8 < M ≤ 9', 9],
    ['9 < M ≤ 10', 9.01],
    ['9 < M ≤ 10', 10],
  ];
  const expected: Record<3 | 4 | 5, Record<string, [number, number] | null>> = {
    3: {
      'M < 6': null,
      'M = 6': [7, 8],
      '6 < M ≤ 7': [8, 9],
      '7 < M ≤ 8': [9, 10],
      '8 < M ≤ 9': [10, 11],
      '9 < M ≤ 10': [11, 12],
    },
    4: {
      'M < 6': null,
      'M = 6': [8, 9],
      '6 < M ≤ 7': [9, 10],
      '7 < M ≤ 8': [10, 11],
      '8 < M ≤ 9': [11, 12],
      '9 < M ≤ 10': [12, 13],
    },
    5: {
      'M < 6': [7, 8],
      'M = 6': [9, 10],
      '6 < M ≤ 7': [10, 11],
      '7 < M ≤ 8': [11, 12],
      '8 < M ≤ 9': [13, 14],
      '9 < M ≤ 10': [14, 15],
    },
  };

  for (const level of [3, 4, 5] as const) {
    it.each(rows)(`year ${level}, %s (M = %d)`, (row, average) => {
      const band = expected[level][row];
      expect(creditBand(level, average)).toEqual(band ? { min: band[0], max: band[1] } : null);
    });
  }

  it('reads an exact mean of integer grades on the right row', () => {
    // 6, 6, 6, 6, 7, 5 → 36 / 6 = 6 exactly: the «M = 6» row.
    expect(creditBand(3, scrutinyAverage([6, 6, 6, 6, 7, 5]) as number)).toEqual({
      min: 7,
      max: 8,
    });
    // 7 × 9 / 9 = 7 exactly: still «6 < M ≤ 7».
    expect(creditBand(4, scrutinyAverage(Array(9).fill(7)) as number)).toEqual({ min: 9, max: 10 });
  });

  it('gives no credit in years 1 and 2', () => {
    expect(creditBand(1, 8)).toBeNull();
    expect(creditBand(2, 8)).toBeNull();
  });

  it('refuses an impossible mean', () => {
    expect(() => creditBand(3, 11)).toThrow(RangeError);
    expect(() => creditBand(3, Number.NaN)).toThrow(RangeError);
  });

  it('never exceeds 40 points over the three years', () => {
    expect(
      (creditBand(3, 10)?.max ?? 0) + (creditBand(4, 10)?.max ?? 0) + (creditBand(5, 10)?.max ?? 0),
    ).toBe(40);
  });
});

describe('creditFor', () => {
  it('assigns the lower end by default', () => {
    expect(creditFor({ level: 5, average: 8.5, behaviourGrade: 8, upper: false })).toEqual({
      ok: true,
      credit: 13,
      band: { min: 13, max: 14 },
    });
  });

  it('assigns the upper end only with behaviour of at least 9', () => {
    expect(creditFor({ level: 5, average: 8.5, behaviourGrade: 9, upper: true })).toMatchObject({
      ok: true,
      credit: 14,
    });
    expect(creditFor({ level: 5, average: 8.5, behaviourGrade: 8, upper: true })).toEqual({
      ok: false,
      reason: 'upper_requires_behaviour_9',
    });
  });

  it('gives no credit when the table has none', () => {
    expect(creditFor({ level: 3, average: 5.5, behaviourGrade: 6, upper: false })).toEqual({
      ok: true,
      credit: null,
      band: null,
    });
    expect(creditFor({ level: 2, average: 9, behaviourGrade: 10, upper: true })).toMatchObject({
      credit: null,
    });
  });
});

describe('recomputeProposal', () => {
  const keep = { threshold: 0.5, keepChangedByHand: true };
  const replace = { threshold: 0.5, keepChangedByHand: false };

  it('follows the new average when nobody changed the proposal', () => {
    const stored = { average: 6, proposedGrade: 6, changedByHand: false };
    expect(recomputeProposal(stored, 7, keep)).toEqual({
      average: 7,
      proposedGrade: 7,
      resetsHand: false,
    });
  });

  it('keeps a proposal changed by hand and updates only its average', () => {
    const stored = { average: 7, proposedGrade: 9, changedByHand: true };
    expect(recomputeProposal(stored, 6, keep)).toEqual({
      average: 6,
      proposedGrade: 9,
      resetsHand: false,
    });
  });

  it('replaces a proposal changed by hand when the school chooses so', () => {
    const stored = { average: 7, proposedGrade: 9, changedByHand: true };
    expect(recomputeProposal(stored, 7, replace)).toEqual({
      average: 7,
      proposedGrade: 7,
      resetsHand: true,
    });
  });

  it('changes nothing when the grades did not change', () => {
    expect(
      recomputeProposal({ average: 6.33, proposedGrade: 6, changedByHand: false }, 19 / 3, keep),
    ).toBeNull();
    expect(
      recomputeProposal({ average: 6, proposedGrade: 8, changedByHand: true }, 6, keep),
    ).toBeNull();
  });

  it('clears the proposal when every grade of the period was cancelled', () => {
    const stored = { average: 6, proposedGrade: 6, changedByHand: false };
    expect(recomputeProposal(stored, null, keep)).toEqual({
      average: null,
      proposedGrade: null,
      resetsHand: false,
    });
  });

  it('uses the school threshold', () => {
    const stored = { average: null, proposedGrade: null, changedByHand: false };
    expect(recomputeProposal(stored, 6.6, { ...keep, threshold: 0.7 })?.proposedGrade).toBe(6);
  });
});
