import { describe, expect, it } from 'vitest';
import {
  absenceCovers,
  addMonths,
  anticipationSigning,
  anticipations,
  type ClassDayLesson,
  checkCoverCriteria,
  checkStaffAbsence,
  classChangeCancelledNotice,
  classChangeHour,
  classChangeNotice,
  classChangeSlot,
  classDayChanges,
  contestedHours,
  coverReasons,
  DEFAULT_COVER_CRITERIA,
  DEFAULT_COVER_OPTIONS,
  followedStudentsAway,
  hourBankBalance,
  knownAnticipationSignature,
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

describe("hours at disposal by the school's types and plessi (SUB-4)", () => {
  const base = { owedMinutes: 0, substitutionsThisMonth: 0 };
  it("takes the hours at disposal in the order of the school's types, untyped ones after", () => {
    const ranked = rankCandidates([
      { ...base, teacherId: 'third', available: true, availableRank: 2 },
      { ...base, teacherId: 'untyped', available: true, availableRank: null },
      { ...base, teacherId: 'first', available: true, availableRank: 0 },
      { ...base, teacherId: 'none', available: false },
      { ...base, teacherId: 'second', available: true, availableRank: 1 },
    ]);
    expect(ranked.map((c) => c.teacherId)).toEqual(['first', 'second', 'third', 'untyped', 'none']);
  });

  it('says the hour is at disposal, and when to check the plesso', () => {
    expect(
      coverReasons({
        ...base,
        teacherId: 'e',
        available: true,
        availableRank: 1,
        checkCampus: true,
      }),
    ).toEqual(['available', 'check_campus']);
  });
});

describe("the school's own criteria", () => {
  const base = { available: false, owedMinutes: 0, substitutionsThisMonth: 0 };
  const people = [
    { ...base, teacherId: 'busy-month', teachesClass: true, substitutionsThisMonth: 5 },
    { ...base, teacherId: 'stranger' },
    { ...base, teacherId: 'at-disposal', available: true, substitutionsThisMonth: 2 },
  ];

  it('ranks by the criteria in the order the school chose', () => {
    expect(rankCandidates(people).map((c) => c.teacherId)).toEqual([
      'at-disposal',
      'busy-month',
      'stranger',
    ]);
    expect(
      rankCandidates(people, {}, ['teaches_class', 'no_extra_cost']).map((c) => c.teacherId),
    ).toEqual(['busy-month', 'at-disposal', 'stranger']);
    expect(rankCandidates(people, {}, ['fewest_substitutions']).map((c) => c.teacherId)).toEqual([
      'stranger',
      'at-disposal',
      'busy-month',
    ]);
  });

  it('ignores a criterion left out, and orders by id when nothing is left', () => {
    expect(rankCandidates(people, {}, []).map((c) => c.teacherId)).toEqual([
      'at-disposal',
      'busy-month',
      'stranger',
    ]);
    const support = [
      { ...base, teacherId: 'a' },
      { ...base, teacherId: 'b', supportTeacher: true },
    ];
    expect(
      rankCandidates(support, { absentIsSupport: true }, ['support_for_support'])[0]?.teacherId,
    ).toBe('b');
    expect(rankCandidates(support, { absentIsSupport: true }, [])[0]?.teacherId).toBe('a');
  });

  it('accepts only known criteria, each once', () => {
    expect(checkCoverCriteria(['owes_hours', 'freed'])).toEqual({
      ok: true,
      criteria: ['owes_hours', 'freed'],
    });
    expect(checkCoverCriteria(['owes_hours', 'owes_hours'])).toEqual({
      ok: false,
      reason: 'repeated_criterion',
    });
    expect(checkCoverCriteria(['seniority'])).toEqual({ ok: false, reason: 'unknown_criterion' });
    expect(checkCoverCriteria([...DEFAULT_COVER_CRITERIA]).ok).toBe(true);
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

describe('classDayChanges and anticipations (SUB-6)', () => {
  const lesson = (slot: number, teacherId: string, extra: Partial<ClassDayLesson> = {}) => ({
    slot,
    teacherId,
    teachingId: `tch_${teacherId}_${slot}`,
    support: false,
    away: false,
    ...extra,
  });
  const day: ClassDayLesson[] = [
    lesson(1, 'usr_a'),
    lesson(2, 'usr_b'),
    lesson(3, 'usr_c'),
    lesson(4, 'usr_d'),
    lesson(4, 'usr_s', { support: true }),
  ];

  it('offers a late entry in the first hour and an early exit in the last', () => {
    expect(classDayChanges(1, day)).toEqual({ lateEntry: true, earlyExit: false });
    expect(classDayChanges(4, day)).toEqual({ lateEntry: false, earlyExit: true });
    expect(classDayChanges(2, day)).toEqual({ lateEntry: false, earlyExit: false });
  });

  it('counts the hours already away: after a late entry in the 1st, the 2nd may enter later', () => {
    const later = day.map((l) => (l.slot === 1 ? { ...l, away: true } : l));
    expect(classDayChanges(2, later).lateEntry).toBe(true);
    const earlier = day.map((l) => (l.slot === 4 ? { ...l, away: true } : l));
    expect(classDayChanges(3, earlier).earlyExit).toBe(true);
  });

  it('offers neither when the school does not allow it', () => {
    expect(classDayChanges(1, day, { lateEntries: false, earlyExits: true }).lateEntry).toBe(false);
    expect(classDayChanges(4, day, { lateEntries: true, earlyExits: false }).earlyExit).toBe(false);
  });

  it('proposes who has the last hour and is free now, never the support post', () => {
    expect(anticipations(2, day, () => true)).toEqual([
      { teacherId: 'usr_d', teachingId: 'tch_usr_d_4', movedSlot: 4 },
    ]);
    expect(anticipations(2, day, (id) => id !== 'usr_d')).toEqual([]);
  });

  it('after an anticipation proposes who has the new last hour', () => {
    const moved = day.map((l) => (l.slot === 4 ? { ...l, away: true } : l));
    expect(anticipations(2, moved, () => true)).toEqual([
      { teacherId: 'usr_c', teachingId: 'tch_usr_c_3', movedSlot: 3 },
    ]);
    // The last hour itself is not anticipated: it is an early exit.
    expect(anticipations(3, moved, () => true)).toEqual([]);
  });

  it('tells the families the hour of entry or of exit, never who is absent', () => {
    const later = day.map((l) => (l.slot === 1 ? { ...l, away: true } : l));
    expect(classChangeSlot('late_entry', later)).toBe(2);
    const earlier = day.map((l) => (l.slot === 4 ? { ...l, away: true } : l));
    expect(classChangeSlot('early_exit', earlier)).toBe(3);
    expect(
      classChangeNotice({ kind: 'early_exit', className: '3ª A', date: '2026-11-05', atSlot: 3 }),
    ).toEqual({
      title: 'Uscita anticipata della 3ª A il 05/11/2026',
      body: 'Il 05/11/2026 la classe 3ª A esce al termine della 3ª ora, per l’assenza di un docente. Si chiede di prendere visione.',
    });
    expect(
      classChangeNotice({ kind: 'late_entry', className: '3ª A', date: '2026-11-05', atSlot: 2 })
        .body,
    ).toContain('entra alla 2ª ora');
  });

  it('proposes none when the school does not use anticipations', () => {
    expect(anticipations(2, day, () => true, { anticipations: false })).toEqual([]);
    expect(DEFAULT_COVER_OPTIONS).toEqual({
      anticipations: true,
      lateEntries: true,
      earlyExits: true,
      notifyFamilies: true,
      anticipationSignature: 'own_subject',
    });
  });
});

describe('anticipationSigning (SUB-8)', () => {
  const posts = {
    absentSubjectId: 'sbj_art',
    classSubjectIds: ['sbj_maths'],
    ownSubjectIds: ['sbj_maths', 'sbj_physics'],
  };

  it('signs their own subject in their own role, by default', () => {
    expect(anticipationSigning('own_subject', posts, 'sbj_maths')).toEqual({
      ok: true,
      as: 'own_subject',
    });
    expect(anticipationSigning('own_subject', posts, 'sbj_art')).toEqual({
      ok: false,
      reason: 'anticipation_own_subject',
    });
    // A subject of theirs taught in another class is not the lesson that moved.
    expect(anticipationSigning('own_subject', posts, 'sbj_physics')).toMatchObject({ ok: false });
  });

  it('signs as the substitute when the school prefers it', () => {
    expect(anticipationSigning('substitute', posts, 'sbj_art')).toEqual({
      ok: true,
      as: 'substitute',
    });
    expect(anticipationSigning('substitute', posts, 'sbj_physics')).toMatchObject({ ok: true });
    expect(anticipationSigning('substitute', posts, 'sbj_latin')).toEqual({
      ok: false,
      reason: 'substitution_subject_mismatch',
    });
  });

  it('reads an unknown stored choice as the starting value', () => {
    expect(knownAnticipationSignature('substitute')).toBe('substitute');
    expect(knownAnticipationSignature('whatever')).toBe('own_subject');
  });
});

describe('classChangeHour (SUB-8)', () => {
  it('follows the timetable of the class when there is one', () => {
    expect(classChangeHour('late_entry', [{ fromSlot: 1, toSlot: 2 }], [1, 2, 4, 5])).toBe(4);
    expect(classChangeHour('early_exit', [{ fromSlot: 5, toSlot: 6 }], [1, 2, 3, 5, 6])).toBe(3);
    expect(classChangeHour('late_entry', [{ fromSlot: 1, toSlot: 6 }], [1, 2, 3])).toBe(0);
  });

  it('counts the hours away alone without a timetable', () => {
    expect(
      classChangeHour('late_entry', [
        { fromSlot: 1, toSlot: 1 },
        { fromSlot: 2, toSlot: 3 },
      ]),
    ).toBe(4);
    expect(classChangeHour('early_exit', [{ fromSlot: 5, toSlot: 6 }])).toBe(4);
    expect(classChangeHour('early_exit', [{ fromSlot: 1, toSlot: 6 }])).toBe(0);
    expect(classChangeHour('late_entry', [{ fromSlot: 10, toSlot: 12 }])).toBe(0);
  });
});

describe('classChangeCancelledNotice (SUB-8)', () => {
  it('says the change is taken back, never who or why', () => {
    const notice = classChangeCancelledNotice({
      kind: 'early_exit',
      className: '3ª A',
      date: '2026-11-05',
    });
    expect(notice.title).toBe('Annullata l’uscita anticipata della 3ª A il 05/11/2026');
    expect(notice.body).toContain('esce secondo l’orario');
    expect(
      classChangeCancelledNotice({ kind: 'late_entry', className: '3ª A', date: '2026-11-05' })
        .body,
    ).toContain('entra secondo l’orario');
  });
});
