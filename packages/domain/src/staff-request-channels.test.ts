import { describe, expect, it } from 'vitest';
import {
  checkStaffRequestDecision,
  checkStaffRequestSubmission,
  DEFAULT_STAFF_REQUEST_CHANNEL_POLICY,
  staffRequestSubmittedOn,
} from './staff-request-channels';

const today = '2026-11-08';

describe('checkStaffRequestSubmission', () => {
  it('starts with both: the register and the paper form', () => {
    expect(DEFAULT_STAFF_REQUEST_CHANNEL_POLICY).toEqual({ submission: 'both', decision: 'both' });
    expect(checkStaffRequestSubmission('both', 'register', today)).toEqual({ ok: true });
    expect(checkStaffRequestSubmission('both', 'paper', today, '2026-11-05')).toEqual({ ok: true });
  });

  it('follows the school: only the register refuses paper, only paper refuses the register', () => {
    expect(checkStaffRequestSubmission('register', 'paper', today, today)).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkStaffRequestSubmission('paper', 'register', today)).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
    expect(checkStaffRequestSubmission('paper', 'paper', today, today)).toEqual({ ok: true });
  });

  it('refuses a form handed in after today', () => {
    expect(checkStaffRequestSubmission('both', 'paper', today, '2026-11-09')).toEqual({
      ok: false,
      reason: 'date_in_future',
    });
  });
});

describe('checkStaffRequestDecision', () => {
  const paper = { decidedOn: '2026-11-07', submittedOn: '2026-11-05' };

  it('takes the register or the paper as the school chose', () => {
    expect(checkStaffRequestDecision('both', 'register', today)).toEqual({ ok: true });
    expect(checkStaffRequestDecision('both', 'paper', today, paper)).toEqual({ ok: true });
    expect(checkStaffRequestDecision('register', 'paper', today, paper)).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkStaffRequestDecision('paper', 'register', today)).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
  });

  it('dates a paper decision between the submission and today', () => {
    expect(
      checkStaffRequestDecision('both', 'paper', today, { ...paper, decidedOn: '2026-11-10' }),
    ).toEqual({ ok: false, reason: 'date_in_future' });
    expect(
      checkStaffRequestDecision('paper', 'paper', today, { ...paper, decidedOn: '2026-11-04' }),
    ).toEqual({ ok: false, reason: 'decided_before_submission' });
  });
});

describe('staffRequestSubmittedOn', () => {
  it('counts the day the form was handed in, else the day of the register', () => {
    expect(staffRequestSubmittedOn({ channel: 'paper', submittedOn: '2026-11-02' }, today)).toBe(
      '2026-11-02',
    );
    expect(staffRequestSubmittedOn({ channel: 'register', submittedOn: null }, today)).toBe(today);
  });
});
