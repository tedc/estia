import { describe, expect, it } from 'vitest';
import { evaluateTimetable } from './timetable-drafts';
import { type SolverInput, solveTimetable } from './timetable-solver';

/**
 * TOOL-1 rules of the generator: most gaps a day, teachers across campuses, the time budget.
 * Two invented classes in two campuses, one teacher of maths in both.
 */
function twoCampuses(overrides: Partial<SolverInput> = {}): SolverInput {
  return {
    week: { days: [1, 2], morningSlots: 4 },
    profile: 'liceo',
    classes: [
      { id: 'A', campusId: 'nord' },
      { id: 'B', campusId: 'sud' },
    ],
    lessons: [
      { id: 'A_mat', classId: 'A', subjectId: 'mat', teacherIds: ['t_mat'], hours: 2 },
      {
        id: 'A_ita',
        classId: 'A',
        subjectId: 'ita',
        teacherIds: ['t_ita_a'],
        hours: 6,
        maxPerDay: 4,
      },
      { id: 'B_mat', classId: 'B', subjectId: 'mat', teacherIds: ['t_mat'], hours: 2 },
      {
        id: 'B_ita',
        classId: 'B',
        subjectId: 'ita',
        teacherIds: ['t_ita_b'],
        hours: 6,
        maxPerDay: 4,
      },
    ],
    teachers: [{ id: 't_mat' }, { id: 't_ita_a' }, { id: 't_ita_b' }],
    respectWishes: false,
    seed: 7,
    iterations: 20_000,
    ...overrides,
  };
}

/** Fills each class's day with Italian except the maths hours given. */
function placementsWith(math: { A: [number, number][]; B: [number, number][] }) {
  const out = [];
  for (const cls of ['A', 'B'] as const)
    for (const day of [1, 2])
      for (let slot = 1; slot <= 4; slot++) {
        const isMath = math[cls].some(([d, s]) => d === day && s === slot);
        out.push({ lessonId: `${cls}_${isMath ? 'mat' : 'ita'}`, day, slot, roomId: null });
      }
  return out;
}

describe('teachers across campuses (TOOL-1)', () => {
  it('reports a change of campus without the free hours to travel', () => {
    const input = twoCampuses({ campusTravelSlots: 1 });
    // Monday: 1st hour in the north, 2nd in the south: no time to travel.
    const bad = evaluateTimetable(
      input,
      placementsWith({
        A: [
          [1, 1],
          [2, 1],
        ],
        B: [
          [1, 2],
          [2, 4],
        ],
      }),
    );
    expect(bad.violations).toEqual([
      { kind: 'campus_travel', teacherId: 't_mat', day: 1, slot: 2 },
    ]);
    // One free hour between them is enough.
    const good = evaluateTimetable(
      input,
      placementsWith({
        A: [
          [1, 1],
          [2, 1],
        ],
        B: [
          [1, 3],
          [2, 4],
        ],
      }),
    );
    expect(good.violations).toEqual([]);
  });

  it('has no rule without the travel hours, or with one campus', () => {
    const placements = placementsWith({
      A: [
        [1, 1],
        [2, 1],
      ],
      B: [
        [1, 2],
        [2, 2],
      ],
    });
    expect(evaluateTimetable(twoCampuses(), placements).violations).toEqual([]);
    const oneCampus = twoCampuses({
      campusTravelSlots: 1,
      classes: [
        { id: 'A', campusId: 'nord' },
        { id: 'B', campusId: 'nord' },
      ],
    });
    expect(evaluateTimetable(oneCampus, placements).violations).toEqual([]);
  });

  it('generates a timetable that leaves time to travel', () => {
    const result = solveTimetable(twoCampuses({ campusTravelSlots: 1 }));
    expect(result.ok).toBe(true);
    expect(result.violations).toEqual([]);
  });

  it('refuses a room of another campus', () => {
    const input = twoCampuses({
      rooms: [{ id: 'lab_sud', kind: 'lab', campusId: 'sud' }],
    });
    input.lessons[0] = { ...input.lessons[0]!, roomIds: ['lab_sud'] };
    expect(solveTimetable(input).setup).toEqual([
      { kind: 'room_other_campus', lessonId: 'A_mat', roomId: 'lab_sud' },
    ]);
  });
});

describe('most gaps a day (TOOL-1)', () => {
  it('reports a day with more gaps than the teacher accepts', () => {
    const input = twoCampuses({
      teachers: [{ id: 't_mat', maxGapsPerDay: 0 }, { id: 't_ita_a' }, { id: 't_ita_b' }],
    });
    const result = evaluateTimetable(
      input,
      placementsWith({
        A: [
          [1, 1],
          [2, 1],
        ],
        B: [
          [1, 4],
          [2, 2],
        ],
      }),
    );
    expect(result.violations).toEqual([
      { kind: 'teacher_gaps_over', teacherId: 't_mat', day: 1, gaps: 2 },
    ]);
  });

  it('generates days without gaps when the teacher accepts none', () => {
    const result = solveTimetable(
      twoCampuses({
        teachers: [{ id: 't_mat', maxGapsPerDay: 0 }, { id: 't_ita_a' }, { id: 't_ita_b' }],
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('time budget (TOOL-1)', () => {
  it('stops when the time is over, with the best it has', () => {
    let now = 0;
    const result = solveTimetable(
      twoCampuses({
        // Italian four days in a row always costs a little: the search never ends by itself.
        iterations: 1_000_000,
        timeBudgetMs: 5,
        clock: () => {
          now += 1;
          return now;
        },
      }),
    );
    expect(result.search?.stoppedBy).toBe('time');
    expect(result.search?.moves).toBeLessThan(1_000_000);
    expect(result.placements).toHaveLength(16);
  });

  it('says when it found a timetable with nothing to improve', () => {
    const result = solveTimetable({
      week: { days: [1, 2], morningSlots: 2 },
      profile: 'liceo',
      classes: [{ id: 'A' }],
      lessons: ['a', 'b', 'c', 'd'].map((x) => ({
        id: x,
        classId: 'A',
        subjectId: x,
        teacherIds: [`t_${x}`],
        hours: 1,
      })),
      teachers: ['a', 'b', 'c', 'd'].map((x) => ({ id: `t_${x}` })),
      respectWishes: false,
      iterations: 500_000,
    });
    expect(result.search).toEqual({ moves: 0, stoppedBy: 'solved' });
  });

  it('calls the progress now and then', () => {
    const seen: number[] = [];
    solveTimetable(
      twoCampuses({
        iterations: 5000,
        onProgress: (done) => seen.push(done),
      }),
    );
    expect(seen).toEqual([1024, 2048, 3072, 4096]);
  });

  it('stays deterministic without a budget', () => {
    const a = solveTimetable(twoCampuses({ campusTravelSlots: 1 }));
    const b = solveTimetable(twoCampuses({ campusTravelSlots: 1 }));
    expect(a).toEqual(b);
  });
});
