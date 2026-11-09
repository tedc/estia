import { describe, expect, it } from 'vitest';
import {
  answersInRegister,
  checkPaperCommitment,
  checkPaperConsent,
  checkRegisterCommitment,
  commitmentProgress,
  committedCompanions,
  DEFAULT_COMPANION_COMMITMENT_POLICY,
  DEFAULT_CONSENT_ANSWER_CHANNEL,
  type PaperConsentDraft,
  requiredGuardianSignatures,
} from './hybrid-consents';
import { checkTripApproval } from './trips';

const draft: PaperConsentDraft = {
  on: '2026-11-08',
  signedOn: '2026-11-06',
  publishedOn: '2026-11-02',
  deadline: '2026-11-07',
  formWithdrawn: false,
  alreadyAnswered: false,
  allGuardians: false,
  answer: 'accepted',
  studentIsAdult: false,
  signer: 'guardian',
  guardianIds: ['usr_mum'],
  eligibleGuardianIds: ['usr_mum', 'usr_dad'],
};

describe('the school chooses', () => {
  it('starts with both, as the register worked before', () => {
    expect(DEFAULT_CONSENT_ANSWER_CHANNEL).toBe('both');
    expect(DEFAULT_COMPANION_COMMITMENT_POLICY).toEqual({ channel: 'both', beforeApproval: true });
    expect(['register', 'paper', 'both'].map((c) => answersInRegister(c as never))).toEqual([
      true,
      false,
      true,
    ]);
  });
});

describe('requiredGuardianSignatures', () => {
  it('asks two signatures to accept a form for both parents, one to refuse', () => {
    const base = { allGuardians: true, eligibleGuardians: 2 } as const;
    expect(requiredGuardianSignatures({ ...base, answer: 'accepted' })).toBe(2);
    expect(requiredGuardianSignatures({ ...base, answer: 'refused' })).toBe(1);
    expect(requiredGuardianSignatures({ ...base, answer: 'accepted', eligibleGuardians: 1 })).toBe(
      1,
    );
    expect(requiredGuardianSignatures({ ...base, answer: 'accepted', eligibleGuardians: 3 })).toBe(
      2,
    );
    expect(
      requiredGuardianSignatures({ allGuardians: false, answer: 'accepted', eligibleGuardians: 2 }),
    ).toBe(1);
  });
});

describe('checkPaperConsent', () => {
  it('records a slip signed in time by a guardian who may act', () => {
    expect(checkPaperConsent('both', draft)).toEqual({ ok: true });
    expect(checkPaperConsent('paper', draft)).toEqual({ ok: true });
  });

  it('refuses where the school uses only the register, or an answer stands', () => {
    expect(checkPaperConsent('register', draft)).toEqual({ ok: false, reason: 'paper_not_used' });
    expect(checkPaperConsent('both', { ...draft, alreadyAnswered: true })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
  });

  it('checks the date written on the sheet, not the day it is recorded', () => {
    const reason = (d: Partial<PaperConsentDraft>) => {
      const check = checkPaperConsent('both', { ...draft, ...d });
      return check.ok ? 'ok' : check.reason;
    };
    expect(reason({ on: '2026-11-20' })).toBe('ok');
    expect(reason({ signedOn: '2026-11-09' })).toBe('signed_in_future');
    expect(reason({ signedOn: '2026-11-01' })).toBe('signed_before_form');
    expect(reason({ signedOn: '2026-11-08', deadline: '2026-11-07' })).toBe(
      'signed_after_deadline',
    );
    expect(reason({ deadline: null, signedOn: '2026-11-08' })).toBe('ok');
    expect(reason({ formWithdrawn: true })).toBe('form_withdrawn');
  });

  it('wants who answers: the student of age, else guardians who may act', () => {
    const reason = (d: Partial<PaperConsentDraft>) => {
      const check = checkPaperConsent('both', { ...draft, ...d });
      return check.ok ? 'ok' : check.reason;
    };
    expect(reason({ guardianIds: ['usr_other'] })).toBe('signer_not_respondent');
    expect(reason({ guardianIds: [] })).toBe('signer_not_respondent');
    expect(reason({ signer: 'self', guardianIds: [] })).toBe('signer_not_respondent');
    expect(reason({ studentIsAdult: true, signer: 'self', guardianIds: [] })).toBe('ok');
    expect(reason({ studentIsAdult: true })).toBe('signer_not_respondent');
  });

  it('asks both parents when the form needs them, unless they refuse', () => {
    const reason = (d: Partial<PaperConsentDraft>) => {
      const check = checkPaperConsent('both', { ...draft, allGuardians: true, ...d });
      return check.ok ? 'ok' : check.reason;
    };
    expect(reason({})).toBe('second_signature_required');
    expect(reason({ guardianIds: ['usr_mum', 'usr_mum'] })).toBe('same_guardian_twice');
    expect(reason({ guardianIds: ['usr_mum', 'usr_dad'] })).toBe('ok');
    expect(reason({ answer: 'refused' })).toBe('ok');
    expect(reason({ eligibleGuardianIds: ['usr_mum'] })).toBe('ok');
  });
});

describe('companions take on the duty of supervision', () => {
  const at = '2026-11-08T08:00:00.000Z';
  it('counts a tap in the register or the signed sheet, as the school takes them', () => {
    const tapped = { registerAt: at, paperAt: null };
    const signed = { registerAt: null, paperAt: at };
    expect(commitmentProgress(tapped, 'both').where).toBe('register');
    expect(commitmentProgress(signed, 'both').where).toBe('paper');
    // A paper record counts only where the school takes paper; the register always shows.
    expect(commitmentProgress(signed, 'register').where).toBeNull();
    expect(commitmentProgress(tapped, 'paper').where).toBe('register');
    expect(
      committedCompanions([
        commitmentProgress(tapped, 'both'),
        commitmentProgress(signed, 'both'),
        commitmentProgress({ registerAt: null, paperAt: null }, 'both'),
      ]),
    ).toBe(2);
  });

  it('lets the teacher commit in the register once, before the approval', () => {
    const state = { committed: false, tripCancelled: false, tripApproved: false };
    expect(checkRegisterCommitment('both', state)).toEqual({ ok: true });
    expect(checkRegisterCommitment('paper', state)).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
    expect(checkRegisterCommitment('both', { ...state, committed: true })).toMatchObject({
      reason: 'already_committed',
    });
    expect(checkRegisterCommitment('both', { ...state, tripApproved: true })).toMatchObject({
      reason: 'trip_approved',
    });
    expect(checkRegisterCommitment('both', { ...state, tripCancelled: true })).toMatchObject({
      reason: 'trip_cancelled',
    });
  });

  it('lets the office record the signed sheet where the school takes paper', () => {
    const state = {
      committed: false,
      tripCancelled: false,
      tripApproved: false,
      signedOn: '2026-11-08',
      on: '2026-11-08',
    };
    expect(checkPaperCommitment('both', state)).toEqual({ ok: true });
    expect(checkPaperCommitment('register', state)).toMatchObject({ reason: 'paper_not_used' });
    expect(checkPaperCommitment('paper', { ...state, committed: true })).toMatchObject({
      reason: 'already_marked',
    });
    expect(checkPaperCommitment('paper', { ...state, signedOn: '2026-11-09' })).toMatchObject({
      reason: 'signed_in_future',
    });
  });

  it('waits for the commitments before the approval, when the school asks it', () => {
    const base = {
      authorised: 16,
      companions: 2,
      studentsPerCompanion: 15,
      disabilityCompanionRatio: 1,
    };
    expect(checkTripApproval(base)).toEqual({ ok: true });
    expect(checkTripApproval({ ...base, committed: 1 })).toEqual({
      ok: false,
      reason: 'companion_commitment_missing',
    });
    expect(checkTripApproval({ ...base, committed: 2 })).toEqual({ ok: true });
    // Too few companions is said first: adding them comes before their commitment.
    expect(checkTripApproval({ ...base, companions: 1, committed: 0 })).toMatchObject({
      reason: 'not_enough_companions',
    });
  });
});
