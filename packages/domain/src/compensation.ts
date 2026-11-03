/**
 * The budget of the accessory compensation (MOF) of a school year: allocations in gross amounts
 * for the employee (lordo dipendente), changed only by motivated variations, and split by the
 * integrative bargaining of the school into lines (activities and figures) paid by the hour or as
 * a lump sum. Amounts are integer cents, never decimals.
 */
import type { CompensationBasis } from './vocabulary';

/**
 * Contributions and taxes borne by the State on the gross for the employee: pension (INPDAP,
 * 24.20%) and IRAP (8.50%), so lordo Stato = lordo dipendente × 1.327. **Da verificare** with a
 * DSGA, kept in thousandths to stay in integers.
 */
export const STATE_GROSS_FACTOR_THOUSANDTHS = 1327;

/** The gross amount for the State of a gross amount for the employee, in cents (rounded). */
export function grossStateCents(grossEmployeeCents: number): number {
  return Math.round((grossEmployeeCents * STATE_GROSS_FACTOR_THOUSANDTHS) / 1000);
}

/**
 * Hourly rates of the CCNL Scuola (table 5 of the CCNL of 29/11/2007), gross for the employee:
 * a starting point the DSGA may change on each line. **Da verificare** against the CCNL in force.
 */
export const CCNL_HOURLY_RATES_CENTS = {
  teacher_teaching: 3500,
  teacher_other: 1750,
  dsga: 1850,
  admin_assistant: 1450,
  technical_assistant: 1450,
  school_assistant: 1250,
} as const;
export type CcnlRate = keyof typeof CCNL_HOURLY_RATES_CENTS;

export type LineProblem = 'hours_required' | 'rate_required' | 'amount_required' | 'mixed_basis';

/** A line of the bargaining as entered: hours and rate, or a lump sum, never both. */
export function lineAmount(input: {
  basis: CompensationBasis;
  hours: number | null;
  hourlyRateCents: number | null;
  lumpSumCents: number | null;
}): { ok: true; amountCents: number } | { ok: false; problem: LineProblem } {
  if (input.basis === 'hourly') {
    if (input.lumpSumCents !== null) return { ok: false, problem: 'mixed_basis' };
    if (!input.hours || input.hours <= 0) return { ok: false, problem: 'hours_required' };
    if (!input.hourlyRateCents || input.hourlyRateCents <= 0)
      return { ok: false, problem: 'rate_required' };
    return { ok: true, amountCents: input.hours * input.hourlyRateCents };
  }
  if (input.hours !== null || input.hourlyRateCents !== null)
    return { ok: false, problem: 'mixed_basis' };
  if (!input.lumpSumCents || input.lumpSumCents <= 0)
    return { ok: false, problem: 'amount_required' };
  return { ok: true, amountCents: input.lumpSumCents };
}

/** Where a fund stands: allocation plus variations, split into lines, and what is left. */
export function fundBalance(input: {
  amountCents: number;
  variationsCents: readonly number[];
  linesCents: readonly number[];
}): { budgetCents: number; distributedCents: number; availableCents: number } {
  const budgetCents = input.variationsCents.reduce((s, v) => s + v, input.amountCents);
  const distributedCents = input.linesCents.reduce((s, v) => s + v, 0);
  return { budgetCents, distributedCents, availableCents: budgetCents - distributedCents };
}

/**
 * Whether a change keeps the fund within its budget: a new line (`addCents` > 0), a variation
 * (`budgetDeltaCents`, negative to cut) or a cancelled variation. The budget is never exceeded,
 * nor brought below zero: a motivated variation must come first.
 */
export function withinBudget(
  balance: { budgetCents: number; distributedCents: number },
  change: { addCents?: number; budgetDeltaCents?: number },
): { ok: true } | { ok: false; reason: 'over_budget' | 'negative_budget'; availableCents: number } {
  const budget = balance.budgetCents + (change.budgetDeltaCents ?? 0);
  const distributed = balance.distributedCents + (change.addCents ?? 0);
  if (budget < 0) return { ok: false, reason: 'negative_budget', availableCents: budget };
  if (distributed > budget)
    return { ok: false, reason: 'over_budget', availableCents: budget - balance.distributedCents };
  return { ok: true };
}
