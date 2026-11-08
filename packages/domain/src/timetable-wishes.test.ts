import { describe, expect, it } from 'vitest';
import type { Placement, SolverInput } from './timetable-solver';
import {
  DEFAULT_WISH_RULES,
  describeWish,
  describeWishReason,
  type WishRules,
  wishesProblem,
  wishOutcomes,
  wishRulesProblem,
  wishTally,
  wishWindow,
} from './timetable-wishes';

const rules: WishRules = { acceptsWishes: true, ...DEFAULT_WISH_RULES };
const names = { classOf: (id: string) => `classe ${id}` };

/** One class, one teacher with 6 hours in a week of 3 days of 4 hours. */
const input = (over: Partial<SolverInput> = {}, wishes = {}): SolverInput => ({
  week: { days: [1, 2, 3], morningSlots: 4 },
  profile: 'liceo',
  classes: [{ id: '1A' }],
  lessons: [{ id: 'L1', classId: '1A', subjectId: 'mat', teacherIds: ['rossi'], hours: 6 }],
  teachers: [{ id: 'rossi', wishes }],
  respectWishes: true,
  ...over,
});
const at = (day: number, slot: number): Placement => ({ lessonId: 'L1', day, slot, roomId: null });

describe('wishWindow', () => {
  it('opens only when the school takes the wishes, until the deadline included', () => {
    expect(wishWindow({ acceptsWishes: false, deadline: null }, '2026-11-08')).toEqual({
      open: false,
      reason: 'not_accepted',
    });
    expect(wishWindow({ acceptsWishes: true, deadline: null }, '2026-11-08')).toEqual({
      open: true,
    });
    expect(wishWindow({ acceptsWishes: true, deadline: '2026-11-08' }, '2026-11-08')).toEqual({
      open: true,
    });
    expect(wishWindow({ acceptsWishes: true, deadline: '2026-11-07' }, '2026-11-08')).toEqual({
      open: false,
      reason: 'closed',
    });
  });
});

describe('wishRulesProblem and wishesProblem', () => {
  it('checks the rules of the school against its week', () => {
    expect(wishRulesProblem(rules, 5)).toBeNull();
    expect(wishRulesProblem({ ...rules, kinds: [] }, 5)).toBe('no_kinds');
    expect(wishRulesProblem({ ...rules, acceptsWishes: false, kinds: [] }, 5)).toBeNull();
    expect(wishRulesProblem({ ...rules, kinds: ['end_by', 'end_by'] }, 5)).toBe('duplicate_kind');
    expect(wishRulesProblem({ ...rules, minFreeDays: 6 }, 5)).toBe('bad_min_free_days');
    expect(wishRulesProblem({ ...rules, minFreeDays: 0 }, 5)).toBe('bad_min_free_days');
  });

  it('refuses a kind the school does not take and a free day among too few days', () => {
    const w = { freeDayAmong: [5], startFrom: null, endBy: null };
    expect(wishesProblem(w, rules)).toBeNull();
    expect(wishesProblem(w, { ...rules, minFreeDays: 2 })).toBe('too_few_free_days');
    expect(wishesProblem({ ...w, freeDayAmong: [1, 5] }, { ...rules, minFreeDays: 2 })).toBeNull();
    expect(wishesProblem({ ...w, startFrom: 2 }, { ...rules, kinds: ['free_day'] })).toBe(
      'kind_not_accepted',
    );
    expect(wishesProblem({ freeDayAmong: [], startFrom: null, endBy: null }, rules)).toBeNull();
  });
});

describe('wishOutcomes', () => {
  it('meets a free day when one of the days chosen has no lessons', () => {
    const placements = [at(1, 1), at(1, 2), at(1, 3), at(2, 1), at(2, 2), at(2, 3)];
    const [o] = wishOutcomes(input({}, { freeDayAmong: [2, 3] }), placements, 'rossi');
    expect(o).toEqual({ kind: 'free_day', days: [2, 3], slot: null, met: true, reason: null });
  });

  it('says which days were busy when the free day was possible but not met', () => {
    const placements = [at(1, 1), at(1, 2), at(2, 1), at(2, 2), at(3, 1), at(3, 2)];
    const [o] = wishOutcomes(input({}, { freeDayAmong: [2, 3] }), placements, 'rossi');
    expect(o?.met).toBe(false);
    expect(o?.reason).toEqual({
      kind: 'every_day_busy',
      days: [
        { day: 2, hours: 2 },
        { day: 3, hours: 2 },
      ],
    });
    expect(describeWishReason(o?.reason as never, names)).toBe(
      'Le lezioni delle classi hanno occupato tutti i giorni scelti: martedì 2 ore e mercoledì 2 ore.',
    );
  });

  it('says the hours do not fit when the week cannot hold them with the wish', () => {
    // 6 hours, at most 2 a day: no day can be free in a week of 3 days.
    const tight = input(
      { teachers: [{ id: 'rossi', maxPerDay: 2, wishes: { freeDayAmong: [3] } }] },
      {},
    );
    const placements = [at(1, 1), at(1, 2), at(2, 1), at(2, 2), at(3, 1), at(3, 2)];
    const [o] = wishOutcomes(tight, placements, 'rossi');
    expect(o?.reason).toEqual({ kind: 'too_many_hours', hours: 6, capacity: 4 });
  });

  it('lists the hours outside an entry or exit wish, with their class', () => {
    const placements = [at(1, 1), at(1, 2), at(2, 2), at(2, 3), at(3, 2), at(3, 4)];
    const outcomes = wishOutcomes(input({}, { startFrom: 2, endBy: 3 }), placements, 'rossi');
    expect(outcomes.map((o) => [o.kind, o.met])).toEqual([
      ['start_from', false],
      ['end_by', false],
    ]);
    expect(outcomes[0]?.reason).toEqual({
      kind: 'hours_outside',
      hours: [{ day: 1, slot: 1, classId: '1A' }],
    });
    expect(describeWishReason(outcomes[1]?.reason as never, names)).toBe(
      'Le regole delle classi e degli altri docenti non hanno lasciato posto: mercoledì 4ª ora in classe 1A.',
    );
  });

  it('marks every wish as not considered when the draft was generated without them', () => {
    const placements = [at(1, 1), at(1, 2), at(2, 1), at(2, 2), at(3, 1), at(3, 2)];
    const [o] = wishOutcomes(
      input({ respectWishes: false }, { freeDayAmong: [3] }),
      placements,
      'rossi',
    );
    expect(o?.reason).toEqual({ kind: 'not_considered' });
  });

  it('is empty for a teacher without wishes', () => {
    expect(wishOutcomes(input(), [at(1, 1)], 'rossi')).toEqual([]);
    expect(wishOutcomes(input(), [at(1, 1)], 'bianchi')).toEqual([]);
  });
});

describe('wishTally and describeWish', () => {
  it('counts the wishes met over the teachers who wrote some', () => {
    const placements = [at(1, 2), at(1, 3), at(1, 4), at(2, 2), at(2, 3), at(2, 4)];
    expect(wishTally(input({}, { freeDayAmong: [3], startFrom: 2, endBy: 3 }), placements)).toEqual(
      { teachers: 1, total: 3, met: 2 },
    );
    expect(wishTally(input(), placements)).toEqual({ teachers: 0, total: 0, met: 0 });
  });

  it('names the wish in Italian', () => {
    expect(describeWish({ kind: 'free_day', days: [1, 3, 5], slot: null })).toBe(
      'Giorno libero fra lunedì, mercoledì e venerdì',
    );
    expect(describeWish({ kind: 'free_day', days: [6], slot: null })).toBe(
      'Giorno libero il sabato',
    );
    expect(describeWish({ kind: 'start_from', days: [], slot: 2 })).toBe('Ingresso dalla 2ª ora');
    expect(describeWish({ kind: 'end_by', days: [], slot: 5 })).toBe('Uscita entro la 5ª ora');
  });
});
