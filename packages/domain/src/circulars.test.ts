import { describe, expect, it } from 'vitest';
import {
  adhesionChoices,
  adhesionDueOn,
  adhesionSummary,
  checkAdhesionAnswer,
  checkDeadlines,
  isPastDue,
  strikeNoticeText,
  unguaranteedHours,
} from './circulars';

describe('circulars', () => {
  it('lets only a strike be answered with «non ho ancora deciso»', () => {
    expect(adhesionChoices('strike')).toEqual(['join', 'not_join', 'undecided']);
    expect(adhesionChoices('union_assembly')).toEqual(['join', 'not_join']);
  });

  it('gives a strike four days from publication unless a date is asked for', () => {
    expect(adhesionDueOn('strike', '2026-10-21', null)).toBe('2026-10-25');
    expect(adhesionDueOn('strike', '2026-10-21', null, 2)).toBe('2026-10-23');
    expect(adhesionDueOn('strike', '2026-10-21', '2026-10-22')).toBe('2026-10-22');
    expect(adhesionDueOn('other', '2026-10-21', null)).toBeNull();
  });

  it('refuses deadlines in the past and closes the day after', () => {
    expect(checkDeadlines('2026-10-21', '2026-10-21', null)).toEqual({ ok: true });
    expect(checkDeadlines('2026-10-21', null, '2026-10-20')).toEqual({
      ok: false,
      reason: 'deadline_in_the_past',
    });
    expect(isPastDue('2026-10-21', '2026-10-21')).toBe(false);
    expect(isPastDue('2026-10-21', '2026-10-22')).toBe(true);
    expect(isPastDue(null, '2030-01-01')).toBe(false);
  });

  it('checks an answer against the request', () => {
    const strike = { kind: 'strike' as const, dueOn: '2026-10-25' };
    expect(checkAdhesionAnswer(strike, 'undecided', '2026-10-21')).toEqual({ ok: true });
    expect(checkAdhesionAnswer(strike, 'join', '2026-10-26')).toEqual({
      ok: false,
      reason: 'adhesion_closed',
    });
    expect(
      checkAdhesionAnswer({ kind: 'union_assembly', dueOn: null }, 'undecided', '2026-10-21'),
    ).toEqual({ ok: false, reason: 'choice_not_allowed' });
    expect(checkAdhesionAnswer({ kind: null, dueOn: null }, 'join', '2026-10-21')).toEqual({
      ok: false,
      reason: 'no_adhesion_requested',
    });
  });

  it('counts each recipient once, by the latest answer', () => {
    const at = (s: number) => new Date(2026, 9, 21, 8, 0, s);
    expect(
      adhesionSummary(
        ['a', 'b', 'c', 'd'],
        [
          { userId: 'a', choice: 'undecided', answeredAt: at(1) },
          { userId: 'a', choice: 'join', answeredAt: at(2) },
          { userId: 'b', choice: 'not_join', answeredAt: at(1) },
          { userId: 'c', choice: 'undecided', answeredAt: at(1) },
        ],
      ),
    ).toEqual({ join: 1, notJoin: 1, undecided: 1, noAnswer: 1 });
  });
});

describe('unguaranteedHours', () => {
  it('groups the hours of who joins the strike by class, sorted', () => {
    expect(
      unguaranteedHours([
        { classGroupId: 'cls_a', slot: 3 },
        { classGroupId: 'cls_b', slot: 1 },
        { classGroupId: 'cls_a', slot: 1 },
        { classGroupId: 'cls_a', slot: 3 },
      ]),
    ).toEqual([
      { classGroupId: 'cls_a', slots: [1, 3] },
      { classGroupId: 'cls_b', slots: [1] },
    ]);
    expect(strikeNoticeText('30 ottobre', '4ª B', [1, 3])).toMatch(/4ª B.*1ª, 3ª/);
  });
});
