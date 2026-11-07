import { describe, expect, it } from 'vitest';
import {
  absenceCovers,
  addMonths,
  checkStaffAbsence,
  contestedHours,
  coverReasons,
  followedStudentsAway,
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

  it('prefers a free hour that costs nothing, then who knows the class or the section', () => {
    const base = { available: false, owedMinutes: 0, substitutionsThisMonth: 0 };
    const ranked = rankCandidates([
      { ...base, teacherId: 'extra-class', teachesClass: true },
      { ...base, teacherId: 'freed', freed: true },
      { ...base, teacherId: 'freed-section', freed: true, sameSection: true },
      { ...base, teacherId: 'available-class', available: true, teachesClass: true },
      { ...base, teacherId: 'extra-at-school', atSchool: true },
      { ...base, teacherId: 'extra' },
      { ...base, teacherId: 'moves', available: true, teachesClass: true, campusChange: true },
    ]);
    expect(ranked.map((c) => c.teacherId)).toEqual([
      'available-class',
      'freed-section',
      'freed',
      'extra-class',
      'extra-at-school',
      'extra',
      'moves',
    ]);
  });
});

describe('coverReasons', () => {
  it('says why, in words the presidenza can check', () => {
    const base = { teacherId: 't', available: false, owedMinutes: 0, substitutionsThisMonth: 0 };
    expect(coverReasons({ ...base, freed: true, sameSection: true, atSchool: true })).toEqual([
      'freed',
      'same_section',
      'at_school',
    ]);
    expect(coverReasons({ ...base, teachesClass: true, sameSection: true })).toEqual([
      'extra_hour',
      'teaches_class',
    ]);
    expect(coverReasons({ ...base, owedMinutes: 30, campusChange: true })).toEqual([
      'owes_hours',
      'campus_change',
    ]);
  });
});

describe('hours at disposal by kind and plessi (SUB-4)', () => {
  const base = { owedMinutes: 0, substitutionsThisMonth: 0 };
  it('takes the «D» of support first, then disposal, potenziamento, a project last', () => {
    const ranked = rankCandidates([
      { ...base, teacherId: 'p', available: true, availableKind: 'project' as const },
      { ...base, teacherId: 'e', available: true, availableKind: 'enhancement' as const },
      { ...base, teacherId: 'd', available: true },
      { ...base, teacherId: 's', available: true, availableKind: 'support_disposal' as const },
    ]);
    expect(ranked.map((c) => c.teacherId)).toEqual(['s', 'd', 'e', 'p']);
  });

  it('says what the hour at disposal is for, and when to check the plesso', () => {
    expect(
      coverReasons({
        ...base,
        teacherId: 'e',
        available: true,
        availableKind: 'enhancement',
        checkCampus: true,
      }),
    ).toEqual(['available', 'enhancement', 'check_campus']);
    expect(
      coverReasons({ ...base, teacherId: 'd', available: true, availableKind: 'disposal' }),
    ).toEqual(['available']);
  });
});

describe('support teachers (SUB-5)', () => {
  const base = { available: false, owedMinutes: 0, substitutionsThisMonth: 0 };

  it('keeps the support teacher in the class after every other choice that costs nothing', () => {
    const ranked = rankCandidates([
      { ...base, teacherId: 'extra' },
      { ...base, teacherId: 'in-class', supportInClass: true, teachesClass: true },
      { ...base, teacherId: 'available', available: true },
      { ...base, teacherId: 'followed-away', followedStudentAbsent: true, supportTeacher: true },
    ]);
    expect(ranked.map((c) => c.teacherId)).toEqual([
      'available',
      'followed-away',
      'in-class',
      'extra',
    ]);
    expect(coverReasons(ranked[2] as (typeof ranked)[number])).toEqual(['support_in_class']);
    expect(coverReasons(ranked[1] as (typeof ranked)[number])).toEqual(['followed_student_absent']);
  });

  it('puts the other support teachers first when a support teacher is absent', () => {
    const candidates = [
      { ...base, teacherId: 'available', available: true, teachesClass: true },
      { ...base, teacherId: 'support-extra', supportTeacher: true },
    ];
    expect(rankCandidates(candidates).map((c) => c.teacherId)).toEqual([
      'available',
      'support-extra',
    ]);
    expect(rankCandidates(candidates, { absentIsSupport: true }).map((c) => c.teacherId)).toEqual([
      'support-extra',
      'available',
    ]);
    expect(
      coverReasons(candidates[1] as (typeof candidates)[number], { absentIsSupport: true }),
    ).toEqual(['support_teacher', 'extra_hour']);
    expect(coverReasons(candidates[1] as (typeof candidates)[number])).toEqual(['extra_hour']);
  });

  it('frees the support teacher only when every followed student is away from school', () => {
    expect(followedStudentsAway([{ status: 'absent' }, { status: 'exited' }])).toBe(true);
    expect(followedStudentsAway([{ status: 'absent' }, { status: 'present' }])).toBe(false);
    expect(
      followedStudentsAway([{ status: 'out_of_class', activity: 'pcto' }, { status: 'absent' }]),
    ).toBe(false);
    expect(followedStudentsAway([])).toBe(false);
  });
});

describe('contestedHours', () => {
  it('flags the hours of a slot with fewer distinct teachers than hours to cover', () => {
    const who = (...ids: string[]) => ids.map((teacherId) => ({ teacherId }));
    expect(
      contestedHours([
        { slot: 2, candidates: who('a') },
        { slot: 2, candidates: who('a') },
        { slot: 2, candidates: who() },
        { slot: 3, candidates: who('a', 'b') },
        { slot: 3, candidates: who('b') },
      ]),
    ).toEqual([true, true, false, false, false]);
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
