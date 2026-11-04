import { describe, expect, it } from 'vitest';
import { amountDue, reportProblem, reportState } from './compensation-reports';

describe('amountDue', () => {
  const hourly = {
    basis: 'hourly' as const,
    hours: 10,
    hourlyRateCents: 1750,
    amountCents: 17_500,
    hoursDone: 8,
  };

  it('pays the hours done, never more than those appointed', () => {
    expect(amountDue(hourly)).toBe(14_000);
    expect(amountDue({ ...hourly, hoursDone: 12 })).toBe(17_500);
    expect(amountDue({ ...hourly, hoursDone: null })).toBe(0);
  });

  it('pays the lump sum as it is', () => {
    expect(
      amountDue({
        basis: 'lump_sum',
        hours: null,
        hourlyRateCents: null,
        amountCents: 30_000,
        hoursDone: null,
      }),
    ).toBe(30_000);
  });
});

describe('reportProblem', () => {
  const base = {
    status: 'accepted' as const,
    cancelled: false,
    startsOn: '2026-09-01',
    today: '2027-06-10',
    basis: 'hourly' as const,
    hoursDone: 8,
  };

  it('wants an accepted appointment, begun, with hours when paid by the hour', () => {
    expect(reportProblem(base)).toBeNull();
    expect(reportProblem({ ...base, status: 'issued' })).toBe('not_accepted');
    expect(reportProblem({ ...base, cancelled: true })).toBe('not_accepted');
    expect(reportProblem({ ...base, today: '2026-08-31' })).toBe('not_started');
    expect(reportProblem({ ...base, hoursDone: null })).toBe('hours_required');
    expect(reportProblem({ ...base, basis: 'lump_sum' })).toBe('hours_not_allowed');
  });
});

describe('reportState', () => {
  it('goes from submitted to approved or rejected, then paid', () => {
    expect(reportState({ reviewedAt: null, approvedCents: null, paidOn: null })).toBe('submitted');
    expect(reportState({ reviewedAt: '2027-06-20', approvedCents: 100, paidOn: null })).toBe(
      'approved',
    );
    expect(reportState({ reviewedAt: '2027-06-20', approvedCents: null, paidOn: null })).toBe(
      'rejected',
    );
    expect(
      reportState({ reviewedAt: '2027-06-20', approvedCents: 100, paidOn: '2027-08-01' }),
    ).toBe('paid');
  });
});
