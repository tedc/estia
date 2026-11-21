import { describe, expect, it } from 'vitest';
import {
  averageOfMarks,
  familySeesJudgement,
  judgementKeys,
  judgementTrend,
  parseJudgement,
} from './judgements';
import {
  checkSchoolLevelOverrides,
  LEGAL_SCHOOL_LEVEL_RULES,
  PRIMARY_JUDGEMENTS,
  schoolLevelRules,
} from './school-level-rules';

describe('judgements of everyday tests (ORD-8)', () => {
  it('gives each judgement one key, best first', () => {
    expect(judgementKeys(PRIMARY_JUDGEMENTS)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(judgementKeys(Array.from({ length: 10 }, (_, i) => `G${i}`)).at(-1)).toBe('0');
  });

  it('reads the judgement in any case, or its key', () => {
    expect(parseJudgement('  distinto ', PRIMARY_JUDGEMENTS)).toEqual({
      ok: true,
      judgement: 'Distinto',
      rank: 2,
      scaleSize: 6,
    });
    expect(parseJudgement('NON   sufficiente', PRIMARY_JUDGEMENTS)).toMatchObject({
      ok: true,
      judgement: 'Non sufficiente',
      rank: 6,
    });
    expect(parseJudgement('1', PRIMARY_JUDGEMENTS)).toMatchObject({ judgement: 'Ottimo' });
    expect(parseJudgement('', PRIMARY_JUDGEMENTS)).toMatchObject({ ok: false, reason: 'empty' });
    expect(parseJudgement('8', PRIMARY_JUDGEMENTS)).toMatchObject({
      ok: false,
      reason: 'not_in_scale',
    });
    expect(parseJudgement('Eccellente', PRIMARY_JUDGEMENTS)).toMatchObject({
      reason: 'not_in_scale',
    });
  });

  it('never makes a mean of judgements', () => {
    const grades = [
      { value: 8, weight: 1 },
      { value: 6, weight: 1 },
    ];
    expect(averageOfMarks('tenths', grades)).toBe(7);
    expect(averageOfMarks('judgements', grades)).toBeNull();
    expect(averageOfMarks('none', grades)).toBeNull();
  });

  it('shows how the judgements go instead of a number', () => {
    expect(judgementTrend([], 6)).toEqual({
      count: 0,
      latestRank: null,
      direction: null,
      counts: [0, 0, 0, 0, 0, 0],
    });
    const trend = judgementTrend(
      [
        { date: '2026-10-20', rank: 2 },
        { date: '2026-10-01', rank: 4 },
        { date: '2026-10-10', rank: 3 },
      ],
      6,
    );
    expect(trend).toEqual({
      count: 3,
      latestRank: 2,
      direction: 'better',
      counts: [0, 1, 1, 1, 0, 0],
    });
    expect(
      judgementTrend(
        [
          { date: '2026-10-01', rank: 1 },
          { date: '2026-10-02', rank: 3 },
        ],
        6,
      ).direction,
    ).toBe('worse');
    expect(
      judgementTrend(
        [
          { date: '2026-10-01', rank: 3 },
          { date: '2026-10-02', rank: 3 },
        ],
        6,
      ).direction,
    ).toBe('steady');
  });

  it('lets the school choose what the family sees', () => {
    const shown = { visibleToFamily: true, cancelled: false };
    const hidden = { visibleToFamily: false, cancelled: false };
    expect(familySeesJudgement('all', hidden)).toBe(true);
    expect(familySeesJudgement('chosen', shown)).toBe(true);
    expect(familySeesJudgement('chosen', hidden)).toBe(false);
    expect(familySeesJudgement('none', shown)).toBe(false);
    expect(familySeesJudgement('all', { visibleToFamily: true, cancelled: true })).toBe(false);
  });
});

describe('the scale of everyday tests is per level', () => {
  it('starts with the six judgements in the primaria and tenths elsewhere', () => {
    expect(schoolLevelRules('primaria')).toMatchObject({
      dailyEvaluation: 'judgements',
      dailyJudgementScale: [...PRIMARY_JUDGEMENTS],
      familyDailyJudgements: 'chosen',
    });
    expect(schoolLevelRules('secondaria_primo_grado')).toMatchObject({
      dailyEvaluation: 'tenths',
      dailyJudgementScale: [],
    });
    expect(LEGAL_SCHOOL_LEVEL_RULES.infanzia.dailyEvaluation).toBe('none');
  });

  it('follows the scale the school gives the level, or its own list', () => {
    const scale = ['Avanzato', 'Intermedio', 'Base', 'In via di prima acquisizione'];
    expect(
      schoolLevelRules('primaria', null, { judgementScale: scale }).dailyJudgementScale,
    ).toEqual(scale);
    expect(
      schoolLevelRules('primaria', null, {
        judgementScale: scale,
        dailyJudgementScale: ['Sì', 'No'],
      }).dailyJudgementScale,
    ).toEqual(['Sì', 'No']);
    // A media that chooses judgements for everyday tests gets the six of the primaria.
    expect(
      schoolLevelRules('secondaria_primo_grado', null, { dailyEvaluation: 'judgements' })
        .dailyJudgementScale,
    ).toEqual([...PRIMARY_JUDGEMENTS]);
    // A primaria that chooses marks has no list of judgements.
    expect(
      schoolLevelRules('primaria', null, { dailyEvaluation: 'tenths' }).dailyJudgementScale,
    ).toEqual([]);
  });

  it('refuses what the level does not have', () => {
    expect(checkSchoolLevelOverrides('infanzia', { dailyEvaluation: 'judgements' })).toMatchObject({
      ok: false,
      reason: 'not_for_this_level',
    });
    expect(checkSchoolLevelOverrides('primaria', { dailyEvaluation: 'none' })).toMatchObject({
      ok: false,
      field: 'dailyEvaluation',
    });
    expect(
      checkSchoolLevelOverrides('secondaria_secondo_grado', { dailyJudgementScale: ['A', 'B'] }),
    ).toMatchObject({ ok: false, reason: 'not_for_this_level', field: 'dailyJudgementScale' });
    expect(
      checkSchoolLevelOverrides('secondaria_secondo_grado', {
        dailyEvaluation: 'judgements',
        dailyJudgementScale: [' A ', 'B'],
      }),
    ).toEqual({
      ok: true,
      overrides: { dailyEvaluation: 'judgements', dailyJudgementScale: ['A', 'B'] },
    });
    expect(
      checkSchoolLevelOverrides('primaria', { dailyJudgementScale: ['A', 'a'] }),
    ).toMatchObject({
      ok: false,
      reason: 'invalid_scale',
    });
    expect(checkSchoolLevelOverrides('primaria', { familyDailyJudgements: 'none' })).toMatchObject({
      ok: true,
    });
  });
});
