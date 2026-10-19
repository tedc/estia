import { describe, expect, it } from 'vitest';
import { attendanceValidity } from './attendance';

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

  it.each([
    [{ annualMinutes: -1, absentMinutes: 0, derogatedMinutes: 0 }, /annualMinutes/],
    [{ annualMinutes: 100, absentMinutes: Number.NaN, derogatedMinutes: 0 }, /absentMinutes/],
    [{ annualMinutes: 100, absentMinutes: 10, derogatedMinutes: 20 }, /cannot exceed/],
  ])('rejects impossible totals %j', (totals, message) => {
    expect(() => attendanceValidity(totals)).toThrow(message);
  });
});
