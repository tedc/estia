import { describe, expect, it } from 'vitest';
import { checkAssessmentLoad, weekOf } from './assessments';

describe('weekOf', () => {
  it.each([
    ['2026-10-19', '2026-10-19', '2026-10-25'], // Monday
    ['2026-10-21', '2026-10-19', '2026-10-25'], // Wednesday
    ['2026-10-25', '2026-10-19', '2026-10-25'], // Sunday
    ['2026-12-31', '2026-12-28', '2027-01-03'], // across the year
    ['2028-03-01', '2028-02-28', '2028-03-05'], // leap year
  ])('%s is in the week %s – %s', (date, from, to) => {
    expect(weekOf(date)).toEqual({ from, to });
  });

  it('refuses impossible dates', () => {
    expect(() => weekOf('2026-02-30')).toThrow(RangeError);
    expect(() => weekOf('20/10/2026')).toThrow(RangeError);
  });
});

describe('checkAssessmentLoad', () => {
  it('allows up to the daily limit, counting the new one', () => {
    const planned = [{ date: '2026-10-21' }];
    expect(checkAssessmentLoad('2026-10-21', planned, { maxPerDay: 2, maxPerWeek: null })).toEqual({
      ok: true,
      conflicts: [],
    });
  });

  it('refuses one more than the daily limit', () => {
    const planned = [{ date: '2026-10-21' }, { date: '2026-10-21' }, { date: '2026-10-22' }];
    expect(checkAssessmentLoad('2026-10-21', planned, { maxPerDay: 2, maxPerWeek: null })).toEqual({
      ok: false,
      conflicts: [{ rule: 'per_day', limit: 2, count: 3, date: '2026-10-21' }],
    });
  });

  it('checks the week from Monday to Sunday, only when the school sets it', () => {
    const planned = [{ date: '2026-10-19' }, { date: '2026-10-20' }, { date: '2026-10-26' }];
    expect(checkAssessmentLoad('2026-10-25', planned, { maxPerDay: 2, maxPerWeek: 2 })).toEqual({
      ok: false,
      conflicts: [{ rule: 'per_week', limit: 2, count: 3, from: '2026-10-19', to: '2026-10-25' }],
    });
    expect(checkAssessmentLoad('2026-10-25', planned, { maxPerDay: 2, maxPerWeek: null }).ok).toBe(
      true,
    );
  });

  it('reports both limits at once', () => {
    const planned = [{ date: '2026-10-21' }, { date: '2026-10-20' }];
    const result = checkAssessmentLoad('2026-10-21', planned, { maxPerDay: 1, maxPerWeek: 2 });
    expect(result.conflicts.map((c) => c.rule)).toEqual(['per_day', 'per_week']);
  });

  it('uses two a day and no weekly limit by default', () => {
    expect(checkAssessmentLoad('2026-10-21', [{ date: '2026-10-21' }]).ok).toBe(true);
    expect(
      checkAssessmentLoad('2026-10-21', [{ date: '2026-10-21' }, { date: '2026-10-21' }]).ok,
    ).toBe(false);
  });
});
