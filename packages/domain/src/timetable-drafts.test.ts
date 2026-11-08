import { describe, expect, it } from 'vitest';
import {
  carryLocks,
  classHoursOf,
  type DraftHour,
  describeLostLock,
  describePreparation,
  describeSetup,
  describeSwapRefusal,
  describeViolation,
  evaluateTimetable,
  type PlanningPost,
  type PlanningSettings,
  parallelGroupsOf,
  parallelSetProblem,
  prepareSolverInput,
  type ReportNames,
  swapHours,
} from './timetable-drafts';
import { type SolverInput, solveTimetable } from './timetable-solver';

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

  it('pairs a co-teaching post saved without the study group of its curricular post', () => {
    const { input, lessonPosts, problems } = prepareSolverInput(
      settings,
      [
        post('cur', { subjectId: 'elettr', teacherId: 'ing', studyGroupId: 'art', load: load(6) }),
        post('itp', { kind: 'lab_codocent', subjectId: 'elettr', teacherId: 'tec', load: load(2) }),
        post('cur2', { subjectId: 'mecc', teacherId: 'mec', load: load(4) }),
        post('itp2', {
          kind: 'lab_codocent',
          subjectId: 'mecc',
          teacherId: 'tec2',
          studyGroupId: 'art',
          load: load(2),
        }),
      ],
      [],
      { seed: 1, iterations: 0 },
    );
    expect(problems).toEqual([]);
    expect(input.lessons.map((l) => [l.subjectId, l.teacherIds, l.hours])).toEqual([
      ['elettr', ['ing', 'tec'], 2],
      ['mecc', ['mec', 'tec2'], 2],
      ['elettr', ['ing'], 4],
      ['mecc', ['mec'], 2],
    ]);
    expect(Object.values(lessonPosts).slice(0, 2)).toEqual([
      ['cur', 'itp'],
      ['cur2', 'itp2'],
    ]);
  });

  it('leaves out the kinds of wish the school does not take (ORA-5)', () => {
    const terms = [
      {
        teacherId: 'a',
        unavailable: [],
        maxPerDay: null,
        freeDayAmong: [5],
        startFrom: 2,
        endBy: null,
      },
    ];
    const posts = [post('t1', { subjectId: 'ita', teacherId: 'a' })];
    const only = (wishKinds: PlanningSettings['wishKinds']) =>
      prepareSolverInput({ ...settings, ...(wishKinds ? { wishKinds } : {}) }, posts, terms, {
        seed: 1,
        iterations: 100,
      }).input.teachers;
    expect(only(undefined)).toEqual([{ id: 'a', wishes: { freeDayAmong: [5], startFrom: 2 } }]);
    expect(only(['start_from'])).toEqual([{ id: 'a', wishes: { startFrom: 2 } }]);
    expect(only(['end_by'])).toEqual([{ id: 'a' }]);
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

describe('changes by hand and locked hours (ORA-4)', () => {
  // One morning of two hours; t1 teaches in A and B.
  const input: SolverInput = {
    week: { days: [1], morningSlots: 2 },
    profile: 'liceo',
    classes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }],
    lessons: [
      { id: 'Ax', classId: 'A', subjectId: 'x', teacherIds: ['t1'], hours: 1 },
      { id: 'Ay', classId: 'A', subjectId: 'y', teacherIds: ['t2'], hours: 1 },
      { id: 'Bx', classId: 'B', subjectId: 'x', teacherIds: ['t1'], hours: 1 },
      { id: 'Bz', classId: 'B', subjectId: 'z', teacherIds: ['t3'], hours: 1 },
      { id: 'Cp', classId: 'C', subjectId: 'p', teacherIds: ['t4'], hours: 1 },
      { id: 'Cq', classId: 'C', subjectId: 'q', teacherIds: ['t5'], hours: 1 },
    ],
    teachers: ['t1', 't2', 't3', 't4', 't5'].map((id) => ({ id })),
    respectWishes: false,
    iterations: 0,
  };
  const at = (lessonId: string, slot: number) => ({ lessonId, day: 1, slot, roomId: null });
  const placements = [at('Ax', 1), at('Ay', 2), at('Bz', 1), at('Bx', 2), at('Cp', 1), at('Cq', 2)];
  const c1 = { classId: 'C', day: 1, slot: 1 };
  const slot2 = { day: 1, slot: 2 };

  it('checks a draft as it is', () => {
    expect(evaluateTimetable(input, placements).ok).toBe(true);
  });

  it('swaps two hours of a class when no hard rule breaks', () => {
    const outcome = swapHours(input, placements, [], c1, slot2);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.placements).toContainEqual(at('Cq', 1));
    expect(outcome.result.placements).toContainEqual(at('Cp', 2));
  });

  it('refuses a swap that breaks a hard rule, explained as in the report', () => {
    const outcome = swapHours(input, placements, [], { classId: 'A', day: 1, slot: 1 }, slot2);
    expect(outcome).toEqual({
      ok: false,
      problem: 'breaks_rules',
      broken: [{ kind: 'teacher_clash', teacherId: 't1', day: 1, slot: 2 }],
    });
    if (outcome.ok) return;
    expect(describeSwapRefusal(outcome, names)).toBe(
      'Lo scambio rompe una regola rigida: docente t1 in due classi lunedì alla 2ª ora.',
    );
  });

  it('refuses locked hours, missing hours and swaps that change nothing', () => {
    expect(swapHours(input, placements, [c1], c1, slot2)).toEqual({
      ok: false,
      problem: 'hour_locked',
    });
    expect(swapHours(input, placements, [], c1, { day: 1, slot: 3 })).toEqual({
      ok: false,
      problem: 'hour_not_found',
    });
    expect(swapHours(input, [at('Cp', 1), at('Cp', 2)], [], c1, slot2)).toEqual({
      ok: false,
      problem: 'same_lesson',
    });
  });

  it('carries the locked hours to a new input by their teaching posts', () => {
    const { fixed, lost } = carryLocks(
      {
        input,
        lessonPosts: {
          Ax: ['pAx'],
          Ay: ['pAy'],
          Bx: ['pBx'],
          Bz: ['pBz'],
          Cp: ['pCp'],
          Cq: ['pCq'],
        },
        placements,
        locked: [{ classId: 'A', day: 1, slot: 2 }, c1],
      },
      { L1: ['pAy'], L2: ['pAx'] },
    );
    expect(fixed).toEqual([{ lessonId: 'L1', day: 1, slot: 2 }]);
    expect(lost).toEqual([c1]);
    expect(describeLostLock(lost[0] as DraftHour, names)).toBe(
      'classe C, lunedì alla 1ª ora: la lezione bloccata non c’è più nei dati, sbloccala.',
    );
  });
});

describe('lessons at the same time (ORA-6)', () => {
  // Religion of 1A and 1B is one group of students with one teacher; the alternative activity
  // has a teacher per class. The school puts religion and the alternatives in one set.
  const posts = [
    ...['1A', '1B'].map((c, i) =>
      post(`${c}ita`, { classGroupId: c, subjectId: 'ita', teacherId: `ita${i}`, load: load(5) }),
    ),
    post('1Arel', {
      classGroupId: '1A',
      subjectId: 'rel',
      teacherId: 'trel',
      studyGroupId: 'grel',
      load: load(1),
    }),
    post('1Brel', {
      classGroupId: '1B',
      subjectId: 'rel',
      teacherId: 'trel',
      studyGroupId: 'grel',
      load: load(1),
    }),
    post('1Aalt', {
      classGroupId: '1A',
      subjectId: 'alt',
      teacherId: 'talt1',
      studyGroupId: 'galtA',
      load: load(1),
    }),
    post('1Balt', {
      classGroupId: '1B',
      subjectId: 'alt',
      teacherId: 'talt2',
      studyGroupId: 'galtB',
      load: load(1, { roomIds: ['aula9'] }),
    }),
  ];
  const sets = [{ id: 'tps_1', teachingIds: ['1Aalt', '1Balt', '1Arel'] }];

  it('joins the posts of a study group and of a set of the school', () => {
    const groups = parallelGroupsOf(posts, sets);
    expect(new Set(['1Arel', '1Brel', '1Aalt', '1Balt'].map((id) => groups.get(id))).size).toBe(1);
    expect(groups.has('1Aita')).toBe(false);
    // Without the set of the school only religion, one group of students, stays together.
    const alone = parallelGroupsOf(posts, []);
    expect(alone.get('1Arel')).toBe(alone.get('1Brel'));
    expect(alone.has('1Aalt')).toBe(false);
    expect(classHoursOf(posts, sets)).toEqual(
      new Map([
        ['1A', 6],
        ['1B', 6],
      ]),
    );
  });

  it('checks the posts of a set of the school', () => {
    const found = [
      { teachingId: 'a', kind: 'curricular' as const },
      { teachingId: 'b', kind: 'religion' as const },
      { teachingId: 'c', kind: 'support' as const },
      { teachingId: 'd', kind: 'lab_codocent' as const },
    ];
    expect(parallelSetProblem(['a', 'b'], found, [])).toBeNull();
    expect(parallelSetProblem(['a', 'a'], found, [])).toBe('too_few_posts');
    expect(parallelSetProblem(['a', 'x'], found, [])).toBe('post_not_found');
    expect(parallelSetProblem(['a', 'c'], found, [])).toBe('support_post');
    expect(parallelSetProblem(['a', 'd'], found, [])).toBe('codocent_post');
    expect(parallelSetProblem(['a', 'b'], found, ['b'])).toBe('post_in_other_set');
  });

  it('makes one lesson per class and a parallel set across the classes', () => {
    const { input, lessonPosts, problems } = prepareSolverInput(
      settings,
      posts,
      [],
      { seed: 2, iterations: 5_000 },
      sets,
    );
    expect(problems).toEqual([]);
    const rel = input.lessons.filter((l) => l.subjectId === 'rel');
    expect(rel.map((l) => [l.classId, l.teacherIds, l.roomIds])).toEqual([
      ['1A', ['trel', 'talt1'], undefined],
      ['1B', ['trel', 'talt2'], ['aula9']],
    ]);
    expect(rel.map((l) => lessonPosts[l.id])).toEqual([
      ['1Arel', '1Aalt'],
      ['1Brel', '1Balt'],
    ]);
    expect(input.parallel).toEqual([{ id: 'P1', lessonIds: rel.map((l) => l.id) }]);
    const result = solveTimetable(input);
    expect(result.ok).toBe(true);
    const hours = (id: string) =>
      result.placements.filter((p) => p.lessonId === id).map((p) => [p.day, p.slot]);
    expect(hours(rel[0]?.id as string)).toEqual(hours(rel[1]?.id as string));
  });

  it('says when a group cannot be at the same time', () => {
    const { problems } = prepareSolverInput(
      settings,
      [
        post('fra1', { subjectId: 'fra', teacherId: 't1', studyGroupId: 'g', load: load(3) }),
        post('fra2', {
          classGroupId: '1B',
          subjectId: 'fra',
          teacherId: 't1',
          studyGroupId: 'g',
          load: load(2),
        }),
        post('lab1', { subjectId: 'lab', teacherId: 't2', studyGroupId: 'h', load: load(4) }),
        post('lab2', {
          classGroupId: '1B',
          subjectId: 'lab',
          teacherId: 't3',
          studyGroupId: 'h',
          load: load(4),
        }),
        post('itp', {
          kind: 'lab_codocent',
          subjectId: 'lab',
          teacherId: 't4',
          studyGroupId: 'h',
          load: load(2),
        }),
      ],
      [],
      { seed: 1, iterations: 0 },
    );
    expect(problems).toEqual([
      { kind: 'parallel_codocent', teachingId: 'lab1' },
      { kind: 'parallel_hours_mismatch', teachingIds: ['fra1', 'fra2'], hours: [3, 2] },
    ]);
    expect(describePreparation(problems[1] as (typeof problems)[number], names)).toBe(
      'Lezioni contemporanee con ore settimanali diverse (3, 2): cattedra fra1; cattedra fra2.',
    );
    expect(describeViolation({ kind: 'parallel_apart', setId: 'P1', day: 2, slot: 3 }, names)).toBe(
      'Lezioni contemporanee: martedì alla 3ª ora non sono insieme in tutte le classi.',
    );
  });

  // A and B have religion with one teacher at the same hour; C has one hour only.
  const input: SolverInput = {
    week: { days: [1], morningSlots: 2 },
    profile: 'liceo',
    classes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }],
    lessons: [
      { id: 'Ax', classId: 'A', subjectId: 'x', teacherIds: ['t1'], hours: 1 },
      { id: 'Ar', classId: 'A', subjectId: 'r', teacherIds: ['t9'], hours: 1 },
      { id: 'Bz', classId: 'B', subjectId: 'z', teacherIds: ['t3'], hours: 1 },
      { id: 'Br', classId: 'B', subjectId: 'r', teacherIds: ['t9'], hours: 1 },
      { id: 'Cr', classId: 'C', subjectId: 'r', teacherIds: ['t8'], hours: 1 },
    ],
    teachers: ['t1', 't3', 't8', 't9'].map((id) => ({ id })),
    respectWishes: false,
    iterations: 0,
    parallel: [{ id: 'P1', lessonIds: ['Ar', 'Br'] }],
  };
  const at = (lessonId: string, slot: number) => ({ lessonId, day: 1, slot, roomId: null });
  const placements = [at('Ax', 1), at('Ar', 2), at('Bz', 1), at('Br', 2), at('Cr', 1)];
  const a1 = { classId: 'A', day: 1, slot: 1 };
  const slot2 = { day: 1, slot: 2 };

  it('moves the whole set when an hour of it is swapped by hand', () => {
    expect(evaluateTimetable(input, placements).ok).toBe(true);
    const outcome = swapHours(input, placements, [], a1, slot2);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    for (const p of [at('Ar', 1), at('Ax', 2), at('Br', 1), at('Bz', 2)])
      expect(outcome.result.placements).toContainEqual(p);
    expect(outcome.result.violations).toEqual([]);
  });

  it('refuses to move a set when another class of it is locked or has no such hour', () => {
    expect(swapHours(input, placements, [{ classId: 'B', day: 1, slot: 1 }], a1, slot2)).toEqual({
      ok: false,
      problem: 'hour_locked',
    });
    const withC = { ...input, parallel: [{ id: 'P1', lessonIds: ['Ar', 'Br', 'Cr'] }] };
    const outcome = swapHours(withC, placements, [], a1, slot2);
    expect(outcome).toEqual({ ok: false, problem: 'parallel_hour_missing' });
    if (outcome.ok) return;
    expect(describeSwapRefusal(outcome, names)).toContain('in tutte le classi insieme');
  });
});
