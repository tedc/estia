import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PUBLISHED_OUTCOME_RULES,
  type PublishedOutcomeRules,
  publishedOutcome,
  tabelloneVisible,
} from './published-outcomes';

const pending: PublishedOutcomeRules = { suspension: 'pending', visibleDays: null };

describe('publishedOutcome', () => {
  it('says only admitted or not admitted, a year not valid included', () => {
    expect(publishedOutcome('admitted', null, DEFAULT_PUBLISHED_OUTCOME_RULES)).toBe('admitted');
    expect(publishedOutcome('not_admitted', null, DEFAULT_PUBLISHED_OUTCOME_RULES)).toBe(
      'not_admitted',
    );
    expect(publishedOutcome('year_not_valid', null, DEFAULT_PUBLISHED_OUTCOME_RULES)).toBe(
      'not_admitted',
    );
  });

  it('reads a suspended judgement as the school chooses', () => {
    expect(publishedOutcome('suspended_judgement', null, DEFAULT_PUBLISHED_OUTCOME_RULES)).toBe(
      'suspended_judgement',
    );
    expect(publishedOutcome('suspended_judgement', null, pending)).toBe('pending');
  });

  it('shows the September completion once there is one', () => {
    expect(publishedOutcome('suspended_judgement', 'admitted', pending)).toBe('admitted');
    expect(
      publishedOutcome('suspended_judgement', 'not_admitted', DEFAULT_PUBLISHED_OUTCOME_RULES),
    ).toBe('not_admitted');
  });
});

describe('tabelloneVisible', () => {
  const published = new Date('2027-06-12T10:00:00Z');

  it('stays visible when the school sets no limit', () => {
    expect(
      tabelloneVisible(
        published,
        new Date('2028-01-01T00:00:00Z'),
        DEFAULT_PUBLISHED_OUTCOME_RULES,
      ),
    ).toBe(true);
  });

  it('is visible for the days the school chooses, then no more', () => {
    const rules: PublishedOutcomeRules = { suspension: 'shown', visibleDays: 15 };
    expect(tabelloneVisible(published, new Date('2027-06-27T09:59:00Z'), rules)).toBe(true);
    expect(tabelloneVisible(published, new Date('2027-06-27T10:00:00Z'), rules)).toBe(false);
  });

  it('is never visible before its publication', () => {
    expect(
      tabelloneVisible(
        published,
        new Date('2027-06-12T09:00:00Z'),
        DEFAULT_PUBLISHED_OUTCOME_RULES,
      ),
    ).toBe(false);
  });
});
