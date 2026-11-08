import { describe, expect, it, vi } from 'vitest';
import {
  dayLengths,
  matchRooms,
  type SolverInput,
  type SolverLesson,
  solveTimetable,
} from './timetable-solver';

// Seconds of search each: on a busy machine (tests of every package side by side) 5 s is short.
vi.setConfig({ testTimeout: 30_000 });

/**
 * An invented vocational school (alberghiero): three classes of 32 hours, short week with two
 * afternoons, two kitchens, one dining-room lab, one gym. Teachers teach the same subject in all
 * three classes.
 */
function school(overrides: Partial<SolverInput> = {}): SolverInput {
  const subjects: [string, number, { block?: number; rooms?: string[] }?][] = [
    ['ita', 4],
    ['sto', 2],
    ['ing', 3],
    ['fra', 2],
    ['mat', 3],
    ['sci', 2],
    ['fis', 2, { block: 2, rooms: ['gym'] }],
    ['rel', 1],
    ['cuc', 4, { block: 2, rooms: ['k1', 'k2'] }],
    ['sal', 2, { block: 2, rooms: ['s1'] }],
    ['acc', 2],
    ['dir', 2],
    ['ali', 3],
  ];
  // Italian and history share a teacher, as they do.
  const teacherOf = (subject: string) => (subject === 'sto' ? 't_ita' : `t_${subject}`);
  const classes = ['1A', '1B', '1C'].map((id) => ({ id }));
  const lessons: SolverLesson[] = classes.flatMap((c) =>
    subjects.map(([subject, hours, extra]) => ({
      id: `${c.id}_${subject}`,
      classId: c.id,
      subjectId: subject,
      teacherIds: [teacherOf(subject)],
      hours,
      ...(extra?.block ? { block: extra.block } : {}),
      ...(extra?.rooms ? { roomIds: extra.rooms } : {}),
    })),
  );
  const teachers = [...new Set(lessons.flatMap((l) => l.teacherIds))].map((id) => ({ id }));
  return {
    week: { days: [1, 2, 3, 4, 5], morningSlots: 6, afternoon: { days: [2, 4], slots: 2 } },
    profile: 'professionale',
    classes,
    lessons,
    teachers,
    rooms: [
      { id: 'k1', kind: 'lab' },
      { id: 'k2', kind: 'lab' },
      { id: 's1', kind: 'lab' },
      { id: 'gym', kind: 'gym' },
    ],
    respectWishes: true,
    seed: 7,
    iterations: 150_000,
    ...overrides,
  };
}

describe('dayLengths', () => {
  it('spreads the hours evenly, the long days on the afternoons', () => {
    const week = { days: [1, 2, 3, 4, 5], morningSlots: 6, afternoon: { days: [2, 4], slots: 2 } };
    expect(dayLengths(week, 32)).toEqual({ 1: 6, 2: 7, 3: 6, 4: 7, 5: 6 });
    expect(dayLengths({ days: [1, 2, 3, 4, 5, 6], morningSlots: 6 }, 32)).toEqual({
      1: 6,
      2: 6,
      3: 5,
      4: 5,
      5: 5,
      6: 5,
    });
  });

  it('says when the hours do not fit the week', () => {
    expect(dayLengths({ days: [1, 2, 3, 4, 5], morningSlots: 6 }, 32)).toBeNull();
  });
});

describe('matchRooms', () => {
  it('gives each lesson a different allowed room, moving earlier ones if needed', () => {
    expect(matchRooms([[0, 1], [0]]).assignment).toEqual([1, 0]);
    expect(matchRooms([[0], [0]]).matched).toBe(1);
  });
});

describe('solveTimetable', () => {
  it('builds a valid timetable for the short week with afternoons', () => {
    const input = school();
    const result = solveTimetable(input);
    expect(result.setup).toEqual([]);
    expect(result.violations).toEqual([]);
    expect(result.ok).toBe(true);
    // Every hour of every lesson is placed, once.
    for (const l of input.lessons)
      expect(result.placements.filter((p) => p.lessonId === l.id)).toHaveLength(l.hours);
    // No holes for the students: each day of a class runs from the first hour.
    for (const c of input.classes) {
      const mine = result.placements.filter((p) => p.lessonId.startsWith(`${c.id}_`));
      for (const day of input.week.days) {
        const slots = mine
          .filter((p) => p.day === day)
          .map((p) => p.slot)
          .sort((a, b) => a - b);
        expect(slots).toEqual(slots.map((_, i) => i + 1));
      }
    }
    // Labs get a room, never two classes in the same one.
    const lab = result.placements.filter((p) => p.lessonId.endsWith('_cuc'));
    expect(lab.every((p) => p.roomId === 'k1' || p.roomId === 'k2')).toBe(true);
    const busy = new Set<string>();
    for (const p of result.placements.filter((x) => x.roomId)) {
      const key = `${p.roomId}@${p.day}.${p.slot}`;
      expect(busy.has(key)).toBe(false);
      busy.add(key);
    }
    // A vocational school puts its labs in whole blocks.
    expect(result.costs.blocksBroken).toBe(0);
  });

  it('meets the wishes of the teachers when the school accepts them', () => {
    const base = school();
    const input = school({
      teachers: base.teachers.map((t) =>
        t.id === 't_ita' ? { ...t, wishes: { freeDayAmong: [5], startFrom: 2 } } : t,
      ),
    });
    const result = solveTimetable(input);
    expect(result.ok).toBe(true);
    const ita = result.placements.filter((p) => p.lessonId.match(/_(ita|sto)$/));
    expect(ita.some((p) => p.day === 5)).toBe(false);
    expect(ita.some((p) => p.slot === 1)).toBe(false);
    expect(result.costs.wishesUnmet).toBe(0);
  });

  it('never puts a teacher in an hour they are not at the school', () => {
    const base = school();
    const unavailable = [1, 2, 3, 4, 5, 6].map((slot) => ({ day: 1, slot }));
    const result = solveTimetable({
      ...base,
      teachers: base.teachers.map((t) => (t.id === 't_mat' ? { ...t, unavailable } : t)),
    });
    expect(result.ok).toBe(true);
    expect(result.placements.some((p) => p.lessonId.endsWith('_mat') && p.day === 1)).toBe(false);
  });

  it('is the same timetable for the same seed', () => {
    const a = solveTimetable(school({ iterations: 20_000 }));
    const b = solveTimetable(school({ iterations: 20_000 }));
    expect(a.placements).toEqual(b.placements);
  });

  it('refuses a week too short for the hours, before generating', () => {
    const result = solveTimetable(school({ week: { days: [1, 2, 3, 4, 5], morningSlots: 6 } }));
    expect(result.ok).toBe(false);
    expect(result.setup[0]).toEqual({
      kind: 'class_hours_mismatch',
      classId: '1A',
      lessonHours: 32,
      capacity: 30,
    });
  });

  it('says before generating when a teacher or a set of rooms has more hours than the week', () => {
    const base = school();
    const result = solveTimetable({
      ...base,
      teachers: base.teachers.map((t) => (t.id === 't_ita' ? { ...t, maxPerDay: 3 } : t)),
      rooms: (base.rooms ?? []).filter((r) => r.id !== 'k2'),
      lessons: base.lessons.map((l) =>
        l.subjectId === 'cuc' ? { ...l, roomIds: ['k1'], hours: 12 } : l,
      ),
    });
    expect(result.setup).toContainEqual({
      kind: 'teacher_overloaded',
      teacherId: 't_ita',
      hours: 18,
      capacity: 15,
    });
    expect(result.setup).toContainEqual({
      kind: 'rooms_insufficient',
      roomIds: ['k1'],
      hours: 36,
      capacity: 34,
    });
  });

  it('reports what cannot be done, e.g. one lab for two classes at the same hours', () => {
    const result = solveTimetable({
      week: { days: [1], morningSlots: 4 },
      profile: 'tecnico',
      classes: [{ id: 'A' }, { id: 'B' }],
      lessons: ['A', 'B'].map((c) => ({
        id: `${c}_lab`,
        classId: c,
        subjectId: 'lab',
        teacherIds: [`t_${c}`],
        hours: 4,
        block: 2,
        maxPerDay: 4,
        roomIds: ['lab1'],
      })),
      teachers: [{ id: 't_A' }, { id: 't_B' }],
      rooms: [{ id: 'lab1', kind: 'lab' }],
      respectWishes: false,
      iterations: 1000,
    });
    expect(result.ok).toBe(false);
    expect(result.setup).toEqual([
      { kind: 'rooms_insufficient', roomIds: ['lab1'], hours: 8, capacity: 4 },
    ]);
  });
});

describe('solveTimetable with fixed hours (ORA-4)', () => {
  it('keeps the fixed hours where they are and still builds a valid timetable', () => {
    const fixed = [
      { lessonId: '1A_ita', day: 1, slot: 1 },
      { lessonId: '1A_ita', day: 3, slot: 2 },
      { lessonId: '1B_mat', day: 2, slot: 4 },
    ];
    const r = solveTimetable(school({ fixed, iterations: 40_000 }));
    expect(r.setup).toEqual([]);
    expect(r.ok).toBe(true);
    for (const f of fixed) expect(r.placements).toContainEqual(expect.objectContaining(f));
    expect(r.placements.filter((p) => p.lessonId === '1A_ita')).toHaveLength(4);
  });

  it('checks a timetable as it is with every hour fixed and no moves', () => {
    const first = solveTimetable(school({ iterations: 10_000 }));
    const again = solveTimetable(
      school({
        iterations: 0,
        fixed: first.placements.map((p) => ({ lessonId: p.lessonId, day: p.day, slot: p.slot })),
      }),
    );
    expect(again.placements.map((p) => [p.lessonId, p.day, p.slot])).toEqual(
      first.placements.map((p) => [p.lessonId, p.day, p.slot]),
    );
    expect(again.violations).toEqual(first.violations);
    expect(again.costs).toEqual(first.costs);
  });

  it('says before generating when fixed hours do not fit', () => {
    const r = solveTimetable(
      school({
        fixed: [
          { lessonId: 'nope', day: 1, slot: 1 },
          { lessonId: '1A_rel', day: 1, slot: 8 },
          { lessonId: '1A_rel', day: 1, slot: 2 },
          { lessonId: '1A_ita', day: 1, slot: 2 },
          { lessonId: '1A_sto', day: 1, slot: 3 },
          { lessonId: '1A_sto', day: 1, slot: 4 },
          { lessonId: '1A_sto', day: 1, slot: 5 },
        ],
      }),
    );
    expect(r.ok).toBe(false);
    expect(r.setup).toEqual([
      { kind: 'fixed_unknown_lesson', lessonId: 'nope' },
      { kind: 'fixed_outside_day', lessonId: '1A_rel', day: 1, slot: 8 },
      { kind: 'fixed_twice', lessonId: '1A_ita', day: 1, slot: 2 },
      { kind: 'fixed_over_hours', lessonId: '1A_sto', fixed: 3, hours: 2 },
    ]);
  });
});
