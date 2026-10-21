import { describe, expect, it } from 'vitest';
import {
  checkConsentAnswer,
  consentRespondent,
  jointConsentAnswer,
  tallyConsents,
} from './consents';

describe('consentRespondent', () => {
  it('is the student of age, otherwise an eligible guardian', () => {
    expect(
      consentRespondent({ studentIsAdult: true, isSelf: true, isEligibleGuardian: false }),
    ).toBe('self');
    expect(
      consentRespondent({ studentIsAdult: true, isSelf: false, isEligibleGuardian: true }),
    ).toBeNull();
    expect(
      consentRespondent({ studentIsAdult: false, isSelf: false, isEligibleGuardian: true }),
    ).toBe('guardian');
    expect(
      consentRespondent({ studentIsAdult: false, isSelf: true, isEligibleGuardian: false }),
    ).toBeNull();
  });
});

describe('checkConsentAnswer', () => {
  const draft = {
    on: '2026-10-21',
    deadline: '2026-10-30',
    formWithdrawn: false,
    alreadyAnswered: false,
    respondent: 'guardian' as const,
  };
  it('answers once, by the deadline, on a standing form', () => {
    expect(checkConsentAnswer(draft)).toEqual({ ok: true });
    expect(checkConsentAnswer({ ...draft, on: '2026-10-31' })).toMatchObject({
      reason: 'deadline_passed',
    });
    expect(checkConsentAnswer({ ...draft, deadline: null, on: '2027-01-01' })).toEqual({
      ok: true,
    });
    expect(checkConsentAnswer({ ...draft, alreadyAnswered: true })).toMatchObject({
      reason: 'already_answered',
    });
    expect(checkConsentAnswer({ ...draft, formWithdrawn: true })).toMatchObject({
      reason: 'form_withdrawn',
    });
    expect(checkConsentAnswer({ ...draft, respondent: null })).toMatchObject({
      reason: 'not_a_respondent',
    });
  });
});

describe('tallyConsents', () => {
  it('counts per group', () => {
    const tally = tallyConsents([
      { group: '4B', answer: 'accepted' },
      { group: '4B', answer: null },
      { group: '5A', answer: 'refused' },
    ]);
    expect(tally.get('4B')).toEqual({ total: 2, accepted: 1, refused: 0, pending: 1 });
    expect(tally.get('5A')).toEqual({ total: 1, accepted: 0, refused: 1, pending: 0 });
  });
});

describe('jointConsentAnswer', () => {
  it('waits for every guardian, and a refusal decides at once', () => {
    expect(jointConsentAnswer([], 2)).toBe('pending');
    expect(jointConsentAnswer(['accepted'], 2)).toBe('pending');
    expect(jointConsentAnswer(['accepted', 'accepted'], 2)).toBe('accepted');
    expect(jointConsentAnswer(['refused'], 2)).toBe('refused');
    expect(jointConsentAnswer(['accepted'], 1)).toBe('accepted');
    expect(jointConsentAnswer([], 0)).toBe('pending');
  });
});
