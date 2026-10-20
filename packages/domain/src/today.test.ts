import { describe, expect, it } from 'vitest';
import { studentRiskReasons, unsignedHours } from './today';

describe('unsignedHours', () => {
  it('without a timetable, any signed lesson of the class and subject counts', () => {
    const expected = [
      { classGroupId: 'c1', subjectId: 's1', slot: null },
      { classGroupId: 'c2', subjectId: 's1', slot: null },
    ];
    expect(unsignedHours(expected, [{ classGroupId: 'c1', subjectId: 's1', slot: 4 }])).toEqual([
      { classGroupId: 'c2', subjectId: 's1', slot: null },
    ]);
  });

  it('with a timetable, matches the exact hour', () => {
    const expected = [
      { classGroupId: 'c1', subjectId: 's1', slot: 2 },
      { classGroupId: 'c1', subjectId: 's1', slot: 3 },
    ];
    expect(unsignedHours(expected, [{ classGroupId: 'c1', subjectId: 's1', slot: 2 }])).toEqual([
      { classGroupId: 'c1', subjectId: 's1', slot: 3 },
    ]);
  });

  it('does not accept a lesson of another subject or class', () => {
    const expected = [{ classGroupId: 'c1', subjectId: 's1', slot: 1 }];
    expect(
      unsignedHours(expected, [
        { classGroupId: 'c1', subjectId: 's2', slot: 1 },
        { classGroupId: 'c2', subjectId: 's1', slot: 1 },
      ]),
    ).toEqual(expected);
  });

  it('reports a co-taught hour once, in slot order', () => {
    const expected = [
      { classGroupId: 'c1', subjectId: 's1', slot: 5 },
      { classGroupId: 'c1', subjectId: 's1', slot: 1 },
      { classGroupId: 'c1', subjectId: 's1', slot: 5 },
    ];
    expect(unsignedHours(expected, []).map((h) => h.slot)).toEqual([1, 5]);
  });

  it('returns nothing when nothing is expected', () => {
    expect(unsignedHours([], [{ classGroupId: 'c1', subjectId: 's1', slot: 1 }])).toEqual([]);
  });
});

describe('studentRiskReasons', () => {
  it('flags attendance at risk or over the limit', () => {
    expect(studentRiskReasons({ validity: 'at_risk', averages: [] })).toEqual([
      { kind: 'attendance', status: 'at_risk' },
    ]);
    expect(studentRiskReasons({ validity: 'over_limit', averages: [] })).toEqual([
      { kind: 'attendance', status: 'over_limit' },
    ]);
  });

  it('ignores a fine or unknown validity', () => {
    expect(studentRiskReasons({ validity: 'ok', averages: [] })).toEqual([]);
    expect(studentRiskReasons({ validity: 'unknown', averages: [] })).toEqual([]);
  });

  it('flags averages below the pass mark, not at it, not without grades', () => {
    expect(
      studentRiskReasons({
        validity: 'ok',
        averages: [
          { subjectId: 's1', average: 5.75 },
          { subjectId: 's2', average: 6 },
          { subjectId: 's3', average: null },
        ],
      }),
    ).toEqual([{ kind: 'low_average', subjectId: 's1', average: 5.75 }]);
  });

  it('uses the pass mark it is given', () => {
    expect(
      studentRiskReasons(
        { validity: 'ok', averages: [{ subjectId: 's1', average: 6.5 }] },
        {
          passMark: 7,
        },
      ),
    ).toHaveLength(1);
  });
});
