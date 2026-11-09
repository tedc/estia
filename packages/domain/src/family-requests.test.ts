import { describe, expect, it } from 'vitest';
import {
  checkEarlyExitUse,
  checkFamilyActChannel,
  checkFamilyRequest,
  checkRequestDecision,
  DEFAULT_FAMILY_ACT_POLICY,
  earlyExitDecidersOf,
  mayDecideEarlyExit,
  requestState,
} from './family-requests';

describe('the school chooses where the family acts', () => {
  it('starts with both forms for every act, the class teachers deciding', () => {
    expect(DEFAULT_FAMILY_ACT_POLICY).toEqual({
      pickupDelegation: 'both',
      standingPermission: 'both',
      earlyExit: 'both',
      earlyExitDeciders: 'class_teachers',
    });
  });

  it('refuses the register when the school uses only paper, and paper when only the register', () => {
    expect(checkFamilyActChannel('both', 'register')).toEqual({ ok: true });
    expect(checkFamilyActChannel('both', 'paper')).toEqual({ ok: true });
    expect(checkFamilyActChannel('paper', 'register')).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
    expect(checkFamilyActChannel('register', 'paper')).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
  });

  it('reads an unknown choice of deciders as the default', () => {
    expect(earlyExitDecidersOf('presidenza')).toBe('presidenza');
    expect(earlyExitDecidersOf('janitor')).toBe('class_teachers');
  });
});

describe('requests of the family', () => {
  const pending = { cancelled: false, decision: null };

  it('says where a request stands', () => {
    expect(requestState(pending)).toBe('pending');
    expect(requestState({ cancelled: false, decision: 'granted' })).toBe('granted');
    expect(requestState({ cancelled: false, decision: 'refused' })).toBe('refused');
    expect(requestState({ cancelled: true, decision: 'granted' })).toBe('withdrawn');
    expect(requestState({ cancelled: false, decision: 'later' })).toBe('pending');
  });

  it('is decided once, while waiting', () => {
    expect(checkRequestDecision(pending)).toEqual({ ok: true });
    expect(checkRequestDecision({ cancelled: false, decision: 'refused' })).toEqual({
      ok: false,
      reason: 'already_decided',
    });
    expect(checkRequestDecision({ cancelled: true, decision: null })).toEqual({
      ok: false,
      reason: 'request_withdrawn',
    });
  });

  it('in the register is for today or later; on paper is not signed in the future', () => {
    const today = '2026-11-08';
    expect(checkFamilyRequest({ date: today, today, signedOn: null })).toEqual({ ok: true });
    expect(checkFamilyRequest({ date: '2026-11-07', today, signedOn: null })).toEqual({
      ok: false,
      reason: 'date_past',
    });
    // The libretto brought in the morning of a past day, recorded later: still valid.
    expect(checkFamilyRequest({ date: '2026-11-06', today, signedOn: '2026-11-06' })).toEqual({
      ok: true,
    });
    expect(checkFamilyRequest({ date: '2026-11-10', today, signedOn: '2026-11-09' })).toEqual({
      ok: false,
      reason: 'signed_in_future',
    });
    expect(checkFamilyRequest({ date: '2026-11-05', today, signedOn: '2026-11-06' })).toEqual({
      ok: false,
      reason: 'signed_after_date',
    });
  });

  it('lets the class teachers decide an early exit only if the school says so', () => {
    const teacher = { presidenza: false, teachesClass: true };
    const head = { presidenza: true, teachesClass: false };
    const other = { presidenza: false, teachesClass: false };
    expect(mayDecideEarlyExit('class_teachers', teacher)).toBe(true);
    expect(mayDecideEarlyExit('presidenza', teacher)).toBe(false);
    expect(mayDecideEarlyExit('presidenza', head)).toBe(true);
    expect(mayDecideEarlyExit('class_teachers', other)).toBe(false);
  });
});

describe('the early exit cites the request', () => {
  const request = { studentId: 'stu_a', date: '2026-11-08', cancelled: false, decision: null };
  const exit = { studentId: 'stu_a', date: '2026-11-08', kind: 'early_exit' };

  it('accepts a waiting request in the same act, and uses a granted one', () => {
    expect(checkEarlyExitUse(request, exit)).toEqual({ ok: true, accept: true });
    expect(checkEarlyExitUse({ ...request, decision: 'granted' }, exit)).toEqual({
      ok: true,
      accept: false,
    });
  });

  it('refuses another student, another day, another kind, a refused or withdrawn request', () => {
    expect(checkEarlyExitUse(request, { ...exit, studentId: 'stu_b' })).toMatchObject({
      reason: 'request_not_for_exit',
    });
    expect(checkEarlyExitUse(request, { ...exit, date: '2026-11-09' })).toMatchObject({
      reason: 'request_not_for_exit',
    });
    expect(checkEarlyExitUse(request, { ...exit, kind: 'late_entry' })).toMatchObject({
      reason: 'request_not_for_exit',
    });
    expect(checkEarlyExitUse({ ...request, decision: 'refused' }, exit)).toMatchObject({
      reason: 'request_refused',
    });
    expect(checkEarlyExitUse({ ...request, cancelled: true }, exit)).toMatchObject({
      reason: 'request_withdrawn',
    });
  });
});
