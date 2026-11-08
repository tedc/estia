import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRESERVATION_POLICY,
  preservationDeadline,
  preservationRefusal,
  registerDaysToPreserve,
} from './preservation';

describe('the daily register sent to preservation', () => {
  it('waits for the day to be over', () => {
    const policy = DEFAULT_PRESERVATION_POLICY;
    expect(preservationRefusal('2026-11-09', '2026-11-09', 3, policy)).toBe(
      'register_day_not_over',
    );
    expect(preservationRefusal('2026-11-10', '2026-11-09', 0, policy)).toBe(
      'register_day_not_over',
    );
    expect(preservationRefusal('2026-11-06', '2026-11-09', 3, policy)).toBeNull();
  });

  it('sends an empty day only if the school sends empty days', () => {
    expect(preservationRefusal('2026-11-06', '2026-11-09', 0, { sendsEmptyDays: true })).toBeNull();
    expect(preservationRefusal('2026-11-06', '2026-11-09', 0, { sendsEmptyDays: false })).toBe(
      'register_day_empty',
    );
  });

  it('counts the deadline in working days, skipping weekends and national holidays', () => {
    // Friday 6 November 2026: the working day after is Monday 9.
    expect(preservationDeadline('2026-11-06', 1)).toBe('2026-11-09');
    expect(preservationDeadline('2026-11-04', 1)).toBe('2026-11-05');
    expect(preservationDeadline('2026-11-04', 3)).toBe('2026-11-09');
    // 24 December 2026 is a Thursday; 25 and 26 are holidays, then the weekend.
    expect(preservationDeadline('2026-12-24', 1)).toBe('2026-12-28');
    expect(preservationDeadline('2026-11-04', 0)).toBe('2026-11-04');
  });

  it('counts Saturday when the office works on Saturday, and skips the days the school is closed', () => {
    const saturday = { workingSaturday: true };
    // Friday 6 November 2026: with the office open on Saturday, the working day after is Saturday 7.
    expect(preservationDeadline('2026-11-06', 1, saturday)).toBe('2026-11-07');
    expect(preservationDeadline('2026-11-06', 2, saturday)).toBe('2026-11-09');
    // Sunday never counts.
    expect(preservationDeadline('2026-11-07', 1, saturday)).toBe('2026-11-09');
    // The patron saint on Monday 9 November: the deadline moves to Tuesday.
    const closedDays = new Set(['2026-11-09']);
    expect(preservationDeadline('2026-11-06', 1, { workingSaturday: false, closedDays })).toBe(
      '2026-11-10',
    );
    expect(
      registerDaysToPreserve(
        [{ date: '2026-11-06', entryCount: 1 }],
        new Set(),
        '2026-11-10',
        DEFAULT_PRESERVATION_POLICY,
        closedDays,
      ),
    ).toEqual([{ date: '2026-11-06', entryCount: 1, deadline: '2026-11-10', overdue: false }]);
  });

  it('lists the past days not sent yet, with the overdue ones, as the school chose', () => {
    const days = [
      { date: '2026-11-05', entryCount: 2 },
      { date: '2026-11-04', entryCount: 0 },
      { date: '2026-11-06', entryCount: 1 },
      { date: '2026-11-09', entryCount: 4 },
    ];
    const sent = new Set(['2026-11-05']);
    expect(registerDaysToPreserve(days, sent, '2026-11-09', DEFAULT_PRESERVATION_POLICY)).toEqual([
      { date: '2026-11-04', entryCount: 0, deadline: '2026-11-05', overdue: true },
      { date: '2026-11-06', entryCount: 1, deadline: '2026-11-09', overdue: false },
    ]);
    expect(
      registerDaysToPreserve(days, sent, '2026-11-09', {
        ...DEFAULT_PRESERVATION_POLICY,
        sendsEmptyDays: false,
        deadlineWorkingDays: 2,
      }),
    ).toEqual([{ date: '2026-11-06', entryCount: 1, deadline: '2026-11-10', overdue: false }]);
  });
});
