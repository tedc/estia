import { describe, expect, it } from 'vitest';
import {
  ANNUAL_MINUTES_REASONS,
  attendanceValidity,
  checkPersonalAnnualMinutes,
  DEFAULT_ATTENDANCE_OPTIONS,
  DEFAULT_PERSONAL_MINUTES_POLICY,
  effectiveAnnualMinutes,
} from './attendance';

// 32 hours a week × 33 weeks: a common timetable for a professional institute.
const ANNUAL_MINUTES = 32 * 33 * 60;
const ALLOWED = ANNUAL_MINUTES / 4;

describe('attendanceValidity', () => {
  it('allows a quarter of the timetable', () => {
    const result = attendanceValidity({
      annualMinutes: ANNUAL_MINUTES,
      absentMinutes: 0,
      derogatedMinutes: 0,
    });
    expect(result).toEqual({
      status: 'ok',
      allowedAbsentMinutes: ALLOWED,
      countedAbsentMinutes: 0,
      remainingMinutes: ALLOWED,
    });
  });

  it('is still valid exactly at the limit', () => {
    expect(
      attendanceValidity({
        annualMinutes: ANNUAL_MINUTES,
        absentMinutes: ALLOWED,
        derogatedMinutes: 0,
      }).status,
    ).toBe('at_risk');
  });

  it('is over the limit one minute after it', () => {
    const result = attendanceValidity({
      annualMinutes: ANNUAL_MINUTES,
      absentMinutes: ALLOWED + 1,
      derogatedMinutes: 0,
    });
    expect(result.status).toBe('over_limit');
    expect(result.remainingMinutes).toBe(0);
  });

  it('does not count derogated absences', () => {
    const result = attendanceValidity({
      annualMinutes: ANNUAL_MINUTES,
      absentMinutes: ALLOWED + 600,
      derogatedMinutes: ALLOWED,
    });
    expect(result.status).toBe('ok');
    expect(result.countedAbsentMinutes).toBe(600);
  });

  it('flags students at the warning share', () => {
    const atRisk = Math.ceil(ALLOWED * 0.8);
    expect(
      attendanceValidity({
        annualMinutes: ANNUAL_MINUTES,
        absentMinutes: atRisk - 1,
        derogatedMinutes: 0,
      }).status,
    ).toBe('ok');
    expect(
      attendanceValidity({
        annualMinutes: ANNUAL_MINUTES,
        absentMinutes: atRisk,
        derogatedMinutes: 0,
      }).status,
    ).toBe('at_risk');
    expect(
      attendanceValidity(
        { annualMinutes: ANNUAL_MINUTES, absentMinutes: atRisk, derogatedMinutes: 0 },
        { warningShare: 0.9 },
      ).status,
    ).toBe('ok');
  });

  it('flags at the share the school chose', () => {
    const allowed = ALLOWED;
    const totals = (absentMinutes: number) => ({
      annualMinutes: ANNUAL_MINUTES,
      absentMinutes,
      derogatedMinutes: 0,
    });
    // Half of the allowed absences: ok by default, at risk for a school that warns at 50%.
    const half = Math.ceil(allowed / 2);
    expect(attendanceValidity(totals(half)).status).toBe('ok');
    expect(attendanceValidity(totals(half), { warningShare: 0.5 }).status).toBe('at_risk');
    // At 1 the warning comes only on reaching the limit; over it is over the limit anyway.
    expect(attendanceValidity(totals(allowed - 1), { warningShare: 1 }).status).toBe('ok');
    expect(attendanceValidity(totals(allowed), { warningShare: 1 }).status).toBe('at_risk');
    expect(attendanceValidity(totals(allowed + 1), { warningShare: 0.5 }).status).toBe(
      'over_limit',
    );
    expect(DEFAULT_ATTENDANCE_OPTIONS.warningShare).toBe(0.8);
  });

  it.each([0, -0.1, 1.01, Number.NaN])('rejects a warning share of %s', (warningShare) => {
    expect(() =>
      attendanceValidity(
        { annualMinutes: ANNUAL_MINUTES, absentMinutes: 0, derogatedMinutes: 0 },
        { warningShare },
      ),
    ).toThrow(/warningShare/);
  });

  it.each([
    [{ annualMinutes: -1, absentMinutes: 0, derogatedMinutes: 0 }, /annualMinutes/],
    [{ annualMinutes: 100, absentMinutes: Number.NaN, derogatedMinutes: 0 }, /absentMinutes/],
    [{ annualMinutes: 100, absentMinutes: 10, derogatedMinutes: 20 }, /cannot exceed/],
  ])('rejects impossible totals %j', (totals, message) => {
    expect(() => attendanceValidity(totals)).toThrow(message);
  });
});

describe('personal monte ore (TT-2)', () => {
  const CLASS = 990 * 60;
  const input = { annualMinutes: 600 * 60, reason: 'reduced_timetable', reference: 'Delibera 3' };

  it('is admitted up to the class monte ore, for a reason the school admits, with the act', () => {
    expect(checkPersonalAnnualMinutes(input, CLASS)).toEqual({ ok: true });
    expect(checkPersonalAnnualMinutes({ ...input, annualMinutes: CLASS }, CLASS)).toEqual({
      ok: true,
    });
  });

  it('never exceeds the class monte ore', () => {
    expect(checkPersonalAnnualMinutes({ ...input, annualMinutes: CLASS + 60 }, CLASS)).toEqual({
      ok: false,
      error: 'above_class_minutes',
    });
    // Without a class monte ore there is nothing to compare with.
    expect(checkPersonalAnnualMinutes({ ...input, annualMinutes: CLASS + 60 }, null).ok).toBe(true);
  });

  it('refuses zero, negative and fractional minutes', () => {
    for (const annualMinutes of [0, -60, 1.5])
      expect(checkPersonalAnnualMinutes({ ...input, annualMinutes }, CLASS)).toEqual({
        ok: false,
        error: 'not_positive',
      });
  });

  it("follows the school's choice of reasons and of the act", () => {
    const policy = { reasons: ['reduced_timetable'] as const, referenceRequired: true };
    expect(
      checkPersonalAnnualMinutes({ ...input, reason: 'religion_opt_out' }, CLASS, policy),
    ).toEqual({ ok: false, error: 'reason_not_allowed' });
    expect(checkPersonalAnnualMinutes({ ...input, reference: '  ' }, CLASS, policy)).toEqual({
      ok: false,
      error: 'reference_required',
    });
    expect(
      checkPersonalAnnualMinutes({ ...input, reference: null }, CLASS, {
        ...DEFAULT_PERSONAL_MINUTES_POLICY,
        referenceRequired: false,
      }).ok,
    ).toBe(true);
    expect(DEFAULT_PERSONAL_MINUTES_POLICY.reasons).toEqual(ANNUAL_MINUTES_REASONS);
  });

  it('computes the limit on the personal monte ore, never above the class one', () => {
    expect(effectiveAnnualMinutes(CLASS, null)).toEqual({ minutes: CLASS, source: 'class' });
    expect(effectiveAnnualMinutes(null, null)).toEqual({ minutes: null, source: 'class' });
    expect(effectiveAnnualMinutes(CLASS, 36000)).toEqual({ minutes: 36000, source: 'personal' });
    expect(effectiveAnnualMinutes(null, 36000)).toEqual({ minutes: 36000, source: 'personal' });
    expect(effectiveAnnualMinutes(30000, 36000)).toEqual({ minutes: 30000, source: 'class' });
    const { minutes } = effectiveAnnualMinutes(CLASS, 36000);
    expect(
      attendanceValidity({
        annualMinutes: minutes as number,
        absentMinutes: 0,
        derogatedMinutes: 0,
      }).allowedAbsentMinutes,
    ).toBe(9000);
  });
});
