import { describe, expect, it } from 'vitest';
import {
  describePreparation,
  describeSetup,
  describeViolation,
  type PlanningPost,
  type PlanningSettings,
  prepareSolverInput,
  type ReportNames,
} from './timetable-drafts';
import { solveTimetable } from './timetable-solver';

const settings: PlanningSettings = {
  days: [1, 2, 3, 4, 5],
  morningSlots: 6,
  afternoonDays: [],
  afternoonSlots: 0,
  profile: 'professionale',
  acceptsWishes: true,
  weights: null,
};
const load = (weeklyHours: number, extra: Partial<NonNullable<PlanningPost['load']>> = {}) => ({
  weeklyHours,
  blockSize: null,
  maxPerDay: null,
  roomIds: [],
  ...extra,
});
const post = (
  teachingId: string,
  over: Partial<PlanningPost> & Pick<PlanningPost, 'subjectId' | 'teacherId'>,
): PlanningPost => ({
  teachingId,
  kind: 'curricular',
  classGroupId: '1A',
  load: load(4),
  ...over,
});
const names: ReportNames = {
  classOf: (id) => `classe ${id}`,
  teacherOf: (id) => `docente ${id}`,
  roomOf: (id) => `aula ${id}`,
  postOf: (id) => `cattedra ${id}`,
  lessonOf: (id) => `lezione ${id}`,
};

describe('prepareSolverInput', () => {
  it('takes the co-teaching hours out of the curricular post, with both teachers and the lab', () => {
    const { input, lessonPosts, problems } = prepareSolverInput(
      settings,
      [
        post('t1', { subjectId: 'cucina', teacherId: 'chef', load: load(6, { blockSize: 2 }) }),
        post('t2', {
          kind: 'lab_codocent',
          subjectId: 'cucina',
          teacherId: 'itp',
          load: load(4, { blockSize: 2, roomIds: ['k1'] }),
        }),
        post('t3', { kind: 'support', subjectId: 'sostegno', teacherId: 'sos' }),
      ],
      [
        {
          teacherId: 'chef',
          unavailable: [],
          maxPerDay: 4,
          freeDayAmong: [5],
          startFrom: null,
          endBy: null,
        },
      ],
      { seed: 1, iterations: 100 },
    );
    expect(problems).toEqual([]);
    expect(input.lessons).toEqual([
      {
        id: 'L1',
        classId: '1A',
        subjectId: 'cucina',
        teacherIds: ['chef', 'itp'],
        hours: 4,
        block: 2,
        roomIds: ['k1'],
      },
      { id: 'L2', classId: '1A', subjectId: 'cucina', teacherIds: ['chef'], hours: 2, block: 2 },
    ]);
    expect(lessonPosts).toEqual({ L1: ['t1', 't2'], L2: ['t1'] });
    expect(input.teachers).toContainEqual({
      id: 'chef',
      maxPerDay: 4,
      wishes: { freeDayAmong: [5] },
    });
    expect(input.teachers.some((t) => t.id === 'sos')).toBe(false);
    expect(input.rooms).toEqual([{ id: 'k1', kind: 'lab' }]);
    expect(input.week).toEqual({ days: [1, 2, 3, 4, 5], morningSlots: 6 });
  });

  it('says what is missing before generating', () => {
    const { problems } = prepareSolverInput(
      settings,
      [
        post('t1', { subjectId: 'ita', teacherId: 'a', load: null }),
        post('t2', { kind: 'lab_codocent', subjectId: 'chimica', teacherId: 'itp' }),
        post('t3', { subjectId: 'fisica', teacherId: 'b', load: load(2) }),
        post('t4', { kind: 'lab_codocent', subjectId: 'fisica', teacherId: 'itp', load: load(3) }),
      ],
      [],
      { seed: 1, iterations: 100 },
    );
    expect(problems).toEqual([
      { kind: 'load_missing', teachingId: 't1' },
      { kind: 'codocent_without_curricular', teachingId: 't2' },
      { kind: 'codocent_over_curricular', teachingId: 't4', hours: 2, codocentHours: 3 },
    ]);
    expect(describePreparation(problems[2] as (typeof problems)[number], names)).toBe(
      'cattedra t4: 3 ore di compresenza su 2 della cattedra curricolare.',
    );
  });

  it('gives the generator an input it can solve', () => {
    const posts = ['ita', 'mat', 'ing', 'sto', 'sci'].flatMap((subject, i) =>
      ['1A', '1B'].map((c) =>
        post(`${c}${subject}`, {
          classGroupId: c,
          subjectId: subject,
          teacherId: `t${i}`,
          load: load(6),
        }),
      ),
    );
    const { input, problems } = prepareSolverInput(settings, posts, [], {
      seed: 3,
      iterations: 20_000,
    });
    expect(problems).toEqual([]);
    const result = solveTimetable(input);
    expect(result.ok).toBe(true);
    expect(result.placements).toHaveLength(60);
  });
});

describe('the report in Italian', () => {
  it('names the problem and the people', () => {
    expect(
      describeSetup(
        { kind: 'class_hours_mismatch', classId: '1A', lessonHours: 32, capacity: 30 },
        names,
      ),
    ).toBe('classe 1A: 32 ore di lezione, la settimana ne tiene 30.');
    expect(
      describeViolation({ kind: 'teacher_clash', teacherId: 'x', day: 3, slot: 2 }, names),
    ).toBe('docente x in due classi mercoledì alla 2ª ora.');
  });
});
