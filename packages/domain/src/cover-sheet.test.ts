import { describe, expect, it } from 'vitest';
import {
  type CoverSheetPolicy,
  checkCoverSheetPolicy,
  coverSheetAccess,
  coverSheetPolicyOf,
  DEFAULT_COVER_SHEET_POLICY,
  looksLikeSheetCode,
  sheetCampus,
  sheetHourWhen,
  supervisionRefusal,
} from './cover-sheet';

const policy: CoverSheetPolicy = { ...DEFAULT_COVER_SHEET_POLICY, supervision: true };

describe('cover sheet policy', () => {
  it('starts with collaboratori scolastici and the DSGA, each for their plesso', () => {
    expect(DEFAULT_COVER_SHEET_POLICY).toEqual({
      profiles: ['school_assistant', 'dsga'],
      scope: 'campus',
      supervision: false,
      publicLinks: false,
    });
  });

  it('gives the sheet only to ATA profiles', () => {
    expect(
      checkCoverSheetPolicy({ profiles: ['school_assistant', 'technical_assistant'] }),
    ).toEqual({ ok: true });
    expect(checkCoverSheetPolicy({ profiles: ['school_assistant', 'teacher'] })).toEqual({
      ok: false,
      reason: 'not_an_ata_profile',
    });
  });

  it('reads a stored choice it no longer knows as the narrower one', () => {
    expect(
      coverSheetPolicyOf({
        profiles: ['school_assistant', 'gone_role', 'school_assistant'],
        scope: 'galaxy',
        supervision: true,
        publicLinks: false,
      }),
    ).toEqual({
      profiles: ['school_assistant'],
      scope: 'campus',
      supervision: true,
      publicLinks: false,
    });
  });
});

describe('coverSheetAccess and sheetCampus', () => {
  it('shows a collaboratore the plesso they work in, and only that', () => {
    const access = coverSheetAccess([{ role: 'school_assistant', campusId: 'plx_a' }], policy, {
      presidenza: false,
    });
    expect(access).toEqual({ kind: 'campus', campusIds: ['plx_a'] });
    expect(sheetCampus(access, null)).toEqual({ ok: true, campusId: 'plx_a' });
    expect(sheetCampus(access, 'plx_b')).toEqual({ ok: false, reason: 'campus_not_allowed' });
  });

  it('shows the whole school when the school says so, or to a role with no plesso', () => {
    const one = [{ role: 'school_assistant' as const, campusId: 'plx_a' }];
    expect(coverSheetAccess(one, { ...policy, scope: 'school' }, { presidenza: false })).toEqual({
      kind: 'school',
    });
    expect(
      coverSheetAccess([{ role: 'dsga', campusId: null }], policy, { presidenza: false }),
    ).toEqual({ kind: 'school' });
    expect(sheetCampus({ kind: 'school' }, 'plx_b')).toEqual({ ok: true, campusId: 'plx_b' });
  });

  it('shows nothing to a profile the school did not choose', () => {
    const access = coverSheetAccess([{ role: 'technical_assistant', campusId: null }], policy, {
      presidenza: false,
    });
    expect(access).toEqual({ kind: 'none' });
    expect(sheetCampus(access, null)).toEqual({ ok: false, reason: 'no_access' });
  });

  it('shows every plesso to the presidenza', () => {
    expect(coverSheetAccess([], policy, { presidenza: true })).toEqual({ kind: 'school' });
  });
});

describe('sheetHourWhen', () => {
  const bells = [
    { slot: 1, start: 8 * 60, end: 9 * 60 },
    { slot: 2, start: 9 * 60, end: 10 * 60 },
  ];
  it('places an hour before, in and after the bell', () => {
    expect(sheetHourWhen(2, bells, 8 * 60 + 30)).toBe('later');
    expect(sheetHourWhen(2, bells, 9 * 60)).toBe('now');
    expect(sheetHourWhen(1, bells, 9 * 60)).toBe('past');
  });
  it('does not guess without bell times', () => {
    expect(sheetHourWhen(3, bells, 9 * 60)).toBeNull();
  });
});

describe('supervisionRefusal', () => {
  const base = {
    policy,
    access: { kind: 'campus' as const, campusIds: ['plx_a'] },
    classCampusId: 'plx_a',
    uncovered: true,
    today: true,
    when: 'now' as const,
  };
  it('lets a collaboratore mark an uncovered hour of their plesso', () => {
    expect(supervisionRefusal(base)).toBeNull();
  });
  it('refuses when the school does not use the mark, elsewhere, covered or over', () => {
    expect(supervisionRefusal({ ...base, policy: DEFAULT_COVER_SHEET_POLICY })).toBe(
      'supervision_off',
    );
    expect(supervisionRefusal({ ...base, classCampusId: 'plx_b' })).toBe('campus_not_allowed');
    expect(supervisionRefusal({ ...base, uncovered: false })).toBe('hour_not_uncovered');
    expect(supervisionRefusal({ ...base, when: 'past' })).toBe('hour_past');
    expect(supervisionRefusal({ ...base, today: false })).toBe('not_today');
    expect(supervisionRefusal({ ...base, access: { kind: 'none' } })).toBe('no_access');
  });
});

describe('looksLikeSheetCode', () => {
  it('takes only codes of the right shape', () => {
    expect(looksLikeSheetCode('a'.repeat(32))).toBe(true);
    expect(looksLikeSheetCode('a'.repeat(31))).toBe(false);
    expect(looksLikeSheetCode(`${'a'.repeat(31)}/`)).toBe(false);
  });
});
