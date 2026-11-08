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

describe('checkAssessmentLoad with the school choices (REG-6)', () => {
  const day = '2026-10-22';
  const twoADay = { maxPerDay: 2, maxPerWeek: null };

  it('counts only the kinds the school counts', () => {
    const limits = { ...twoADay, countedKinds: ['written', 'practical'] as const };
    const planned = [
      { date: day, kind: 'written' as const },
      { date: day, kind: 'oral' as const },
      { date: day, kind: 'oral' as const },
    ];
    expect(checkAssessmentLoad(day, planned, limits, { kind: 'written' }).ok).toBe(true);
    expect(
      checkAssessmentLoad(day, [...planned, { date: day, kind: 'practical' }], limits, {
        kind: 'written',
      }),
    ).toEqual({ ok: false, conflicts: [{ rule: 'per_day', limit: 2, count: 3, date: day }] });
  });

  it('always allows a kind that does not count', () => {
    const limits = { ...twoADay, countedKinds: ['written'] as const };
    const planned = [
      { date: day, kind: 'written' as const },
      { date: day, kind: 'written' as const },
    ];
    expect(checkAssessmentLoad(day, planned, limits, { kind: 'oral' }).ok).toBe(true);
    expect(checkAssessmentLoad(day, planned, limits, { kind: 'written' }).ok).toBe(false);
  });

  it('counts every kind when the school has not chosen', () => {
    const planned = [
      { date: day, kind: 'oral' as const },
      { date: day, kind: 'graphic' as const },
    ];
    expect(checkAssessmentLoad(day, planned, twoADay, { kind: 'oral' }).ok).toBe(false);
  });

  it('weighs a group assessment only on its members', () => {
    const german = { date: day, kind: 'written' as const, students: ['anna'] };
    const spanish = { date: day, kind: 'written' as const, students: ['luca'] };
    // One test each: a whole-class test makes two for everyone.
    expect(checkAssessmentLoad(day, [german, spanish], twoADay, { kind: 'written' }).ok).toBe(true);
    const withClass = [{ date: day, kind: 'written' as const }, german, spanish];
    expect(checkAssessmentLoad(day, withClass, twoADay, { kind: 'written' })).toEqual({
      ok: false,
      conflicts: [{ rule: 'per_day', limit: 2, count: 3, date: day }],
    });
    // Another German test: Anna would have three; a Spanish one leaves Luca at two.
    expect(
      checkAssessmentLoad(day, [{ date: day }, german], twoADay, { students: ['anna'] }).ok,
    ).toBe(false);
    expect(
      checkAssessmentLoad(day, [{ date: day }, german], twoADay, { students: ['luca'] }).ok,
    ).toBe(true);
  });

  it('counts a student in two groups once for each', () => {
    const planned = [
      { date: day, students: ['anna', 'luca'] },
      { date: day, students: ['anna'] },
    ];
    expect(checkAssessmentLoad(day, planned, twoADay, { students: ['luca'] }).ok).toBe(true);
    expect(checkAssessmentLoad(day, planned, twoADay, { students: ['anna'] }).ok).toBe(false);
    expect(checkAssessmentLoad(day, planned, twoADay).ok).toBe(false);
  });

  it('applies the groups to the week too', () => {
    const planned = [
      { date: '2026-10-19', students: ['anna'] },
      { date: '2026-10-20', students: ['luca'] },
    ];
    const weekly = { maxPerDay: 2, maxPerWeek: 2 };
    expect(checkAssessmentLoad(day, planned, weekly, { students: ['anna'] }).ok).toBe(true);
    expect(
      checkAssessmentLoad(day, [...planned, { date: '2026-10-21' }], weekly).conflicts,
    ).toEqual([{ rule: 'per_week', limit: 2, count: 3, from: '2026-10-19', to: '2026-10-25' }]);
  });
});
