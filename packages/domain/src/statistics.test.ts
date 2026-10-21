import { describe, expect, it } from 'vitest';
import { dropoutRisk, gradeDistribution, gradeTrend } from './statistics';

describe('gradeDistribution', () => {
  it('counts whole grades', () => {
    const d = gradeDistribution([6.5, 6, 4.25, 10, 0.5]);
    expect(d.find((b) => b.grade === 6)?.count).toBe(2);
    expect(d.find((b) => b.grade === 1)?.count).toBe(1);
    expect(d.reduce((s, b) => s + b.count, 0)).toBe(5);
  });
});

describe('gradeTrend', () => {
  it('compares the later half with the earlier one', () => {
    expect(
      gradeTrend([
        { date: '2026-10-01', value: 7 },
        { date: '2026-10-10', value: 7 },
        { date: '2026-11-01', value: 5 },
        { date: '2026-11-10', value: 5.5 },
      ]),
    ).toBe(-1.75);
    expect(gradeTrend([{ date: '2026-10-01', value: 7 }])).toBeNull();
  });
});

describe('dropoutRisk', () => {
  it('lists the signals and grades the level', () => {
    expect(
      dropoutRisk({
        absenceShare: 0.05,
        trend: 0.5,
        disciplinaryNotes: 0,
        insufficientSubjects: 0,
      }),
    ).toEqual({
      level: 'none',
      signals: [],
    });
    expect(
      dropoutRisk({
        absenceShare: 0.2,
        trend: null,
        disciplinaryNotes: 1,
        insufficientSubjects: 0,
      }),
    ).toEqual({
      level: 'attention',
      signals: ['absences'],
    });
    expect(
      dropoutRisk({
        absenceShare: null,
        trend: -1.2,
        disciplinaryNotes: 4,
        insufficientSubjects: 3,
      }),
    ).toEqual({
      level: 'high',
      signals: ['grades_falling', 'notes', 'insufficient_subjects'],
    });
  });
});
