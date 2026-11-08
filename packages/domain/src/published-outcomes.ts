import type { DeferredOutcome, FinalOutcome } from './vocabulary';

/**
 * The tabellone published to the families of the class after the final scrutinio (SCR-3). The
 * Garante privacy («La scuola a prova di privacy») wants only «ammesso / non ammesso» there: no
 * grades, no average, no credit, no debts, in the reserved area of the register and only for the
 * class. What a school may decide differently is a parameter: how a suspended judgement reads
 * before the September completion, and for how many days the tabellone stays visible.
 */

/** How the tabellone shows a suspended judgement still waiting for the September completion. */
export const SUSPENSION_READINGS = ['shown', 'pending'] as const;
export type SuspensionReading = (typeof SUSPENSION_READINGS)[number];

/** What the tabellone says of a student. */
export const PUBLISHED_OUTCOMES = [
  'admitted',
  'not_admitted',
  'suspended_judgement',
  'pending',
] as const;
export type PublishedOutcome = (typeof PUBLISHED_OUTCOMES)[number];

export interface PublishedOutcomeRules {
  /**
   * `shown`: «sospensione del giudizio», never the subjects; `pending`: «esito in attesa» until
   * the council completes the scrutinio in September.
   */
  suspension: SuspensionReading;
  /** Days the tabellone stays visible after its publication; `null` = no limit. */
  visibleDays: number | null;
}

export const DEFAULT_PUBLISHED_OUTCOME_RULES: PublishedOutcomeRules = {
  suspension: 'shown',
  visibleDays: null,
};

/**
 * What the tabellone says of a student: the September completion when there is one; a year not
 * valid is a non-admission (DPR 122/2009, art. 14, c. 7) and reads as such, never with its reason.
 */
export function publishedOutcome(
  outcome: FinalOutcome,
  deferred: DeferredOutcome | null,
  rules: PublishedOutcomeRules,
): PublishedOutcome {
  if (outcome === 'suspended_judgement') {
    if (deferred) return deferred;
    return rules.suspension === 'shown' ? 'suspended_judgement' : 'pending';
  }
  if (outcome === 'year_not_valid') return 'not_admitted';
  return outcome;
}

const DAY_MS = 86_400_000;

/** Whether a tabellone published at `publishedAt` is still visible at `now`. */
export function tabelloneVisible(
  publishedAt: Date,
  now: Date,
  rules: PublishedOutcomeRules,
): boolean {
  if (now.getTime() < publishedAt.getTime()) return false;
  if (rules.visibleDays === null) return true;
  return now.getTime() - publishedAt.getTime() < rules.visibleDays * DAY_MS;
}
