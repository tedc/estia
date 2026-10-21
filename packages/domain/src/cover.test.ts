import { describe, expect, it } from 'vitest';
import {
  absenceCovers,
  addMonths,
  checkStaffAbsence,
  hourBankBalance,
  openOwedMinutes,
  rankCandidates,
} from './cover';

describe('checkStaffAbsence and absenceCovers', () => {
  it('takes hours only within one day', () => {
    const hours = { startsOn: '2026-11-05', endsOn: '2026-11-05', fromSlot: 2, toSlot: 3 };
    expect(checkStaffAbsence(hours)).toEqual({ ok: true });
    expect(checkStaffAbsence({ ...hours, endsOn: '2026-11-06' })).toMatchObject({
      reason: 'slots_invalid',
    });
    expect(checkStaffAbsence({ ...hours, endsOn: '2026-11-04' })).toMatchObject({
      reason: 'dates_out_of_order',
    });
    expect(absenceCovers(hours, '2026-11-05', 2)).toBe(true);
    expect(absenceCovers(hours, '2026-11-05', 4)).toBe(false);
    const days = { startsOn: '2026-11-05', endsOn: '2026-11-07', fromSlot: null, toSlot: null };
    expect(absenceCovers(days, '2026-11-06', 6)).toBe(true);
    expect(absenceCovers(days, '2026-11-08', 1)).toBe(false);
  });
});

describe('rankCandidates', () => {
  it('puts the teachers at disposal first, then who owes hours, then who covered least', () => {
    const ranked = rankCandidates([
      { teacherId: 'a', available: false, owedMinutes: 0, substitutionsThisMonth: 0 },
      { teacherId: 'b', available: false, owedMinutes: 120, substitutionsThisMonth: 3 },
      { teacherId: 'c', available: true, owedMinutes: 0, substitutionsThisMonth: 5 },
      { teacherId: 'd', available: false, owedMinutes: 0, substitutionsThisMonth: 2 },
    ]);
    expect(ranked.map((c) => c.teacherId)).toEqual(['c', 'b', 'a', 'd']);
  });
});

describe('hourBankBalance', () => {
  it('owed minus recovered, corrections signed', () => {
    expect(
      hourBankBalance([
        { kind: 'owed', minutes: 120 },
        { kind: 'recovered', minutes: 60 },
        { kind: 'adjustment', minutes: -30 },
      ]),
    ).toBe(30);
  });
});

describe('openOwedMinutes', () => {
  it('pays the oldest debt first and marks what is past two months', () => {
    const entries = [
      { date: '2026-09-10', kind: 'owed' as const, minutes: 60 },
      { date: '2026-10-20', kind: 'owed' as const, minutes: 120 },
      { date: '2026-10-25', kind: 'recovered' as const, minutes: 90 },
    ];
    expect(openOwedMinutes(entries, '2026-11-11')).toEqual([
      { date: '2026-10-20', remaining: 90, dueBy: '2026-12-20', expired: false },
    ]);
    expect(openOwedMinutes(entries.slice(0, 1), '2026-11-11')).toEqual([
      { date: '2026-09-10', remaining: 60, dueBy: '2026-11-10', expired: true },
    ]);
    expect(addMonths('2026-12-31', 2)).toBe('2027-02-28');
  });
});
