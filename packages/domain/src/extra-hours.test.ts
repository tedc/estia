import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXTRA_HOURS_RULES,
  type ExtraHourItem,
  extraHoursByMonth,
  extraMinutesOf,
  lastDayOfMonth,
  monthsBetween,
} from './extra-hours';

type Cover = Extract<ExtraHourItem, { source: 'substitution' }>;
type Session = Extract<ExtraHourItem, { source: 'support' }>;

const cover = (extra: Partial<Cover> = {}): Cover => ({
  source: 'substitution',
  teacherId: 'usr_a',
  date: '2026-10-21',
  minutes: 50,
  signed: true,
  recovered: false,
  anticipation: false,
  cancelled: false,
  ...extra,
});

const session = (extra: Partial<Session> = {}): Session => ({
  source: 'support',
  teacherId: 'usr_a',
  date: '2026-10-22',
  minutes: 90,
  kind: 'recovery_course',
  cancelled: false,
  ...extra,
});

describe('extraMinutesOf', () => {
  it('counts a signed substitution as one hour, or its minutes if the school chooses so', () => {
    expect(extraMinutesOf(cover(), DEFAULT_EXTRA_HOURS_RULES)).toBe(60);
    expect(
      extraMinutesOf(cover(), { ...DEFAULT_EXTRA_HOURS_RULES, substitutionUnit: 'minutes' }),
    ).toBe(50);
  });

  it('leaves out unsigned, recovered, anticipated and annulled substitutions', () => {
    for (const item of [
      cover({ signed: false }),
      cover({ recovered: true }),
      cover({ anticipation: true }),
      cover({ cancelled: true }),
    ])
      expect(extraMinutesOf(item, DEFAULT_EXTRA_HOURS_RULES)).toBe(0);
  });

  it('counts the meetings of the kinds of course the school chose', () => {
    expect(extraMinutesOf(session(), DEFAULT_EXTRA_HOURS_RULES)).toBe(90);
    expect(extraMinutesOf(session({ kind: 'help_desk' }), DEFAULT_EXTRA_HOURS_RULES)).toBe(90);
    expect(extraMinutesOf(session({ kind: 'enrichment' }), DEFAULT_EXTRA_HOURS_RULES)).toBe(0);
    expect(
      extraMinutesOf(session({ kind: 'enrichment' }), {
        ...DEFAULT_EXTRA_HOURS_RULES,
        supportKinds: ['enrichment'],
      }),
    ).toBe(90);
    expect(extraMinutesOf(session({ cancelled: true }), DEFAULT_EXTRA_HOURS_RULES)).toBe(0);
  });
});

describe('extraHoursByMonth', () => {
  it('adds up by teacher and month, without annulled acts', () => {
    const rows = extraHoursByMonth(
      [
        cover(),
        cover({ date: '2026-10-28' }),
        cover({ date: '2026-10-29', cancelled: true }),
        cover({ teacherId: 'usr_b', date: '2026-11-02' }),
        session(),
        session({ kind: 'help_desk', minutes: 30, date: '2026-11-03' }),
        session({ kind: 'enrichment' }),
      ],
      DEFAULT_EXTRA_HOURS_RULES,
    );
    expect(rows).toEqual([
      {
        teacherId: 'usr_a',
        month: '2026-10',
        substitutions: 2,
        substitutionMinutes: 120,
        supportMinutes: { recovery_course: 90, help_desk: 0, enrichment: 0 },
        totalMinutes: 210,
      },
      {
        teacherId: 'usr_a',
        month: '2026-11',
        substitutions: 0,
        substitutionMinutes: 0,
        supportMinutes: { recovery_course: 0, help_desk: 30, enrichment: 0 },
        totalMinutes: 30,
      },
      {
        teacherId: 'usr_b',
        month: '2026-11',
        substitutions: 1,
        substitutionMinutes: 60,
        supportMinutes: { recovery_course: 0, help_desk: 0, enrichment: 0 },
        totalMinutes: 60,
      },
    ]);
  });

  it('gives no row to a teacher with nothing that counts', () => {
    expect(extraHoursByMonth([cover({ recovered: true })], DEFAULT_EXTRA_HOURS_RULES)).toEqual([]);
  });
});

describe('months', () => {
  it('lists the months of a range across the new year', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual([
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
    expect(monthsBetween('2027-02', '2026-11')).toEqual([]);
  });

  it('knows the last day of a month', () => {
    expect(lastDayOfMonth('2027-02')).toBe('2027-02-28');
    expect(lastDayOfMonth('2028-02')).toBe('2028-02-29');
    expect(lastDayOfMonth('2026-12')).toBe('2026-12-31');
  });
});
