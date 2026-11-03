import { describe, expect, it } from 'vitest';
import { fundBalance, grossStateCents, lineAmount, withinBudget } from './compensation';

describe('grossStateCents', () => {
  it('adds the contributions and IRAP borne by the State', () => {
    expect(grossStateCents(100_000)).toBe(132_700);
    expect(grossStateCents(1750)).toBe(2322);
    expect(grossStateCents(0)).toBe(0);
  });
});

describe('lineAmount', () => {
  it('multiplies hours by the rate, or takes the lump sum', () => {
    expect(
      lineAmount({ basis: 'hourly', hours: 10, hourlyRateCents: 1750, lumpSumCents: null }),
    ).toEqual({ ok: true, amountCents: 17_500 });
    expect(
      lineAmount({ basis: 'lump_sum', hours: null, hourlyRateCents: null, lumpSumCents: 50_000 }),
    ).toEqual({ ok: true, amountCents: 50_000 });
  });

  it('wants what its basis needs, and never both', () => {
    const hourly = {
      basis: 'hourly' as const,
      hours: 10,
      hourlyRateCents: 1750,
      lumpSumCents: null,
    };
    expect(lineAmount({ ...hourly, hours: 0 })).toEqual({ ok: false, problem: 'hours_required' });
    expect(lineAmount({ ...hourly, hourlyRateCents: null })).toEqual({
      ok: false,
      problem: 'rate_required',
    });
    expect(lineAmount({ ...hourly, lumpSumCents: 100 })).toEqual({
      ok: false,
      problem: 'mixed_basis',
    });
    const lump = {
      basis: 'lump_sum' as const,
      hours: null,
      hourlyRateCents: null,
      lumpSumCents: 0,
    };
    expect(lineAmount(lump)).toEqual({ ok: false, problem: 'amount_required' });
    expect(lineAmount({ ...lump, hours: 3, lumpSumCents: 100 })).toEqual({
      ok: false,
      problem: 'mixed_basis',
    });
  });
});

describe('fundBalance and withinBudget', () => {
  const balance = fundBalance({
    amountCents: 100_000,
    variationsCents: [20_000, -5000],
    linesCents: [50_000, 30_000],
  });

  it('adds the variations to the allocation and subtracts the lines', () => {
    expect(balance).toEqual({
      budgetCents: 115_000,
      distributedCents: 80_000,
      availableCents: 35_000,
    });
  });

  it('accepts a line up to what is available, not a cent more', () => {
    expect(withinBudget(balance, { addCents: 35_000 })).toEqual({ ok: true });
    expect(withinBudget(balance, { addCents: 35_001 })).toEqual({
      ok: false,
      reason: 'over_budget',
      availableCents: 35_000,
    });
  });

  it('cuts the budget only above what is already split, never below zero', () => {
    expect(withinBudget(balance, { budgetDeltaCents: -35_000 })).toEqual({ ok: true });
    expect(withinBudget(balance, { budgetDeltaCents: -35_001 })).toMatchObject({
      ok: false,
      reason: 'over_budget',
    });
    expect(
      withinBudget({ budgetCents: 1000, distributedCents: 0 }, { budgetDeltaCents: -1001 }),
    ).toMatchObject({ ok: false, reason: 'negative_budget' });
  });
});
