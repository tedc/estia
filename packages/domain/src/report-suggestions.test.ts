import { describe, expect, it } from 'vitest';
import {
  isExtraCoverHour,
  knownReportSources,
  type RegisterActivity,
  roundToHours,
  suggestReport,
} from './report-suggestions';

describe('roundToHours', () => {
  it('follows the school’s rounding', () => {
    expect(roundToHours(150, 'down')).toBe(2);
    expect(roundToHours(150, 'nearest')).toBe(3);
    expect(roundToHours(140, 'nearest')).toBe(2);
    expect(roundToHours(121, 'up')).toBe(3);
    expect(roundToHours(120, 'up')).toBe(2);
    expect(roundToHours(-5, 'up')).toBe(0);
  });
});

describe('knownReportSources', () => {
  it('keeps known sources once, in the register’s order', () => {
    expect(knownReportSources(['cover_extra_hours', 'old', 'help_desk', 'help_desk'])).toEqual([
      'help_desk',
      'cover_extra_hours',
    ]);
  });
});

describe('suggestReport', () => {
  const activities: RegisterActivity[] = [
    { source: 'recovery_course', label: 'Matematica 2A', date: '2026-10-19', minutes: 90 },
    { source: 'recovery_course', label: 'Matematica 2A', date: '2026-10-12', minutes: 90 },
    { source: 'help_desk', label: 'Sportello di fisica', date: '2026-10-14', minutes: 60 },
    { source: 'cover_extra_hours', label: 'Ore eccedenti', date: '2026-10-15', minutes: 60 },
    // Outside the period.
    { source: 'recovery_course', label: 'Matematica 2A', date: '2026-08-30', minutes: 90 },
  ];
  const base = {
    period: { startsOn: '2026-09-01', endsOn: '2027-06-30' },
    activities,
    rounding: 'down' as const,
    appointedHours: 10,
  };

  it('counts only what the line pays, in the period, grouped with the dates in order', () => {
    const s = suggestReport({ ...base, sources: ['recovery_course', 'help_desk'] });
    expect(s.minutes).toBe(240);
    expect(s.hours).toBe(4);
    expect(s.groups).toEqual([
      {
        source: 'recovery_course',
        label: 'Matematica 2A',
        dates: ['2026-10-12', '2026-10-19'],
        minutes: 180,
      },
      { source: 'help_desk', label: 'Sportello di fisica', dates: ['2026-10-14'], minutes: 60 },
    ]);
    expect(s.overAppointed).toBe(false);
  });

  it('proposes nothing for a line that pays nothing the register knows', () => {
    const s = suggestReport({ ...base, sources: [] });
    expect(s).toEqual({ hours: 0, minutes: 0, groups: [], overAppointed: false });
  });

  it('rounds by the school’s choice and says when it goes beyond the appointment', () => {
    const s = suggestReport({
      ...base,
      sources: ['recovery_course'],
      activities: [activities[0] as RegisterActivity],
      rounding: 'up',
      appointedHours: 1,
    });
    expect(s.hours).toBe(2);
    expect(s.overAppointed).toBe(true);
    expect(
      suggestReport({ ...base, sources: ['recovery_course'], appointedHours: null }).overAppointed,
    ).toBe(false);
  });
});

describe('isExtraCoverHour', () => {
  // 2026-10-15 is a Thursday (4).
  const disposal = [{ weekday: 4, slot: 3, validFrom: '2026-09-01', validTo: null }];

  it('is extra when not at disposal nor recovered', () => {
    expect(isExtraCoverHour({ date: '2026-10-15', slot: 2, recovered: false }, disposal)).toBe(
      true,
    );
  });

  it('is not extra in an hour at disposal in force', () => {
    expect(isExtraCoverHour({ date: '2026-10-15', slot: 3, recovered: false }, disposal)).toBe(
      false,
    );
    expect(
      isExtraCoverHour({ date: '2026-10-15', slot: 3, recovered: false }, [
        { weekday: 4, slot: 3, validFrom: '2026-09-01', validTo: '2026-09-30' },
      ]),
    ).toBe(true);
  });

  it('is not extra when it gave back owed hours', () => {
    expect(isExtraCoverHour({ date: '2026-10-15', slot: 2, recovered: true }, disposal)).toBe(
      false,
    );
  });
});
