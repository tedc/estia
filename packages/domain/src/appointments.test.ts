import { describe, expect, it } from 'vitest';
import {
  appointmentAnswerProblem,
  appointmentIssueProblem,
  appointmentWeight,
} from './appointments';

describe('appointmentIssueProblem', () => {
  const base = {
    startsOn: '2026-11-10',
    endsOn: '2027-06-30',
    respondBy: '2026-11-08',
    today: '2026-11-03',
    amountCents: 17_500,
    count: 2,
    line: { amountCents: 70_000, promisedCents: 35_000 },
  };

  it('accepts appointments that fit the line', () => {
    expect(appointmentIssueProblem(base)).toBeNull();
  });

  it('never promises a line beyond its amount', () => {
    expect(appointmentIssueProblem({ ...base, count: 3 })).toBe('over_line');
  });

  it('wants the dates in order and a deadline between today and the end', () => {
    expect(appointmentIssueProblem({ ...base, endsOn: '2026-11-01' })).toBe('dates_out_of_order');
    expect(appointmentIssueProblem({ ...base, respondBy: '2026-11-02' })).toBe('deadline_past');
    expect(appointmentIssueProblem({ ...base, respondBy: '2027-07-01' })).toBe(
      'deadline_after_end',
    );
  });
});

describe('appointmentAnswerProblem', () => {
  const a = {
    userId: 'usr_a',
    status: 'issued' as const,
    cancelled: false,
    respondBy: '2026-11-08',
  };

  it('lets the person answer once, by the deadline', () => {
    expect(appointmentAnswerProblem(a, 'usr_a', '2026-11-08')).toBeNull();
    expect(appointmentAnswerProblem(a, 'usr_b', '2026-11-08')).toBe('not_yours');
    expect(appointmentAnswerProblem(a, 'usr_a', '2026-11-09')).toBe('expired');
    expect(appointmentAnswerProblem({ ...a, status: 'accepted' }, 'usr_a', '2026-11-05')).toBe(
      'already_answered',
    );
    expect(appointmentAnswerProblem({ ...a, cancelled: true }, 'usr_a', '2026-11-05')).toBe(
      'cancelled',
    );
  });
});

describe('appointmentWeight', () => {
  it('promises the line until declined or cancelled, commits it once accepted', () => {
    expect(appointmentWeight({ status: 'issued', cancelled: false })).toEqual({
      promised: true,
      committed: false,
    });
    expect(appointmentWeight({ status: 'accepted', cancelled: false })).toEqual({
      promised: true,
      committed: true,
    });
    expect(appointmentWeight({ status: 'declined', cancelled: false }).promised).toBe(false);
    expect(appointmentWeight({ status: 'accepted', cancelled: true }).committed).toBe(false);
  });
});
