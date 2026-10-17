import { describe, expect, it } from 'vitest';
import { DEFAULT_GRADE_SCALE, parseGrade, weightedAverage } from './grades';

const STRICT_SCALE = { ...DEFAULT_GRADE_SCALE, plusValue: 0.3, minusValue: 0.3 };

describe('parseGrade', () => {
  it.each([
    ['7', 7],
    ['6+', 6.25],
    ['7-', 6.75],
    ['6½', 6.5],
    ['5/6', 5.5],
    ['6,5', 6.5],
    ['7.75', 7.75],
    [' 8 ', 8],
    ['10', 10],
  ])('reads %s as %d', (written, expected) => {
    expect(parseGrade(written)).toMatchObject({ ok: true, value: expected });
  });

  it('applies the school scale to + and -', () => {
    expect(parseGrade('6+', STRICT_SCALE)).toMatchObject({ ok: true, value: 6.3 });
    expect(parseGrade('6-', STRICT_SCALE)).toMatchObject({ ok: true, value: 5.7 });
  });

  it.each([
    ['', 'empty'],
    ['   ', 'empty'],
    ['sei', 'unrecognized'],
    ['5/7', 'unrecognized'],
    ['6++', 'unrecognized'],
    ['11', 'out_of_range'],
    ['10+', 'out_of_range'],
    ['0', 'out_of_range'],
  ])('rejects %j as %s', (written, reason) => {
    expect(parseGrade(written)).toMatchObject({ ok: false, reason });
  });
});

describe('weightedAverage', () => {
  it('weighs each grade', () => {
    expect(
      weightedAverage([
        { value: 6, weight: 1 },
        { value: 8, weight: 3 },
      ]),
    ).toBe(7.5);
  });

  it('ignores zero-weight grades (e.g. formative assessments)', () => {
    expect(
      weightedAverage([
        { value: 4, weight: 0 },
        { value: 7, weight: 1 },
      ]),
    ).toBe(7);
  });

  it('returns null when nothing counts', () => {
    expect(weightedAverage([])).toBeNull();
    expect(weightedAverage([{ value: 5, weight: 0 }])).toBeNull();
  });

  it('rounds to two decimals', () => {
    expect(
      weightedAverage([
        { value: 6.25, weight: 1 },
        { value: 7, weight: 1 },
        { value: 7, weight: 1 },
      ]),
    ).toBe(6.75);
  });
});
