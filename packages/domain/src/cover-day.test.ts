import { describe, expect, it } from 'vitest';
import {
  type CoverDayInput,
  coTeacherCovers,
  coverDay,
  type DayLesson,
  hourPosition,
  teacherHourState,
} from './cover-day';

// A Thursday (ISO weekday 4).
const DAY = '2026-11-05';

const lesson = (
  teacherId: string,
  classGroupId: string,
  slot: number,
  extra: Partial<DayLesson> = {},
): DayLesson => ({
  teachingId: `${teacherId}|${classGroupId}|${extra.subjectName ?? 'Italiano'}`,
  weekday: 4,
  slot,
  classGroupId,
  teacherId,
  subjectName: 'Italiano',
  support: false,
  durationMinutes: 60,
  ...extra,
});

/** The case of the register's e2e (`cover.e2e.test.ts`), written as the tool reads it. */
function school(extra: Partial<CoverDayInput> = {}): CoverDayInput {
  return {
    date: DAY,
    teachers: [
      { id: 'rossi', name: 'Prof. Rossi' },
      { id: 'bianchi', name: 'Prof. Bianchi' },
      { id: 'busy', name: 'Prof. Occupato' },
      { id: 'disp', name: 'Prof. Disponibile' },
    ],
    classes: [
      { id: '4B', name: '4ª B', section: 'B', campusId: null },
      { id: '3A', name: '3ª A', section: 'A', campusId: null },
    ],
    lessons: [
      lesson('rossi', '4B', 2),
      lesson('busy', '3A', 2, { subjectName: 'Storia' }),
      lesson('bianchi', '3A', 3),
    ],
    availability: [{ teacherId: 'disp', weekday: 4, slot: 2, typeId: null }],
    availabilityTypes: [],
    absences: [{ teacherId: 'rossi', fromSlot: 1, toSlot: 3 }],
    classesAway: [],
    owedMinutes: {},
    substitutionsThisMonth: {},
    choices: [],
    ...extra,
  };
}

describe('coverDay', () => {
  it('shows the uncovered hour and the free teachers, best first, as the register does', () => {
    const day = coverDay(school());
    expect(day.uncovered).toHaveLength(1);
    const [hour] = day.uncovered;
    expect(hour).toMatchObject({ className: '4ª B', slot: 2, absentTeacherName: 'Prof. Rossi' });
    const names = hour?.candidates.map((c) => c.displayName);
    expect(names?.[0]).toBe('Prof. Disponibile');
    expect(names).toContain('Prof. Bianchi');
    expect(names).not.toContain('Prof. Occupato');
    expect(hour?.candidates[0]?.reasons).toEqual(['available']);
    // Bianchi teaches after the hour: already at school, but an extra hour.
    expect(hour?.candidates.find((c) => c.teacherId === 'bianchi')?.reasons).toEqual([
      'extra_hour',
      'at_school',
    ]);
  });

  it('frees the teacher whose class is away, ahead of an extra hour', () => {
    const day = coverDay(
      school({ classesAway: [{ classGroupId: '3A', fromSlot: null, toSlot: null }] }),
    );
    const ids = day.uncovered[0]?.candidates.map((c) => c.teacherId);
    expect(ids).toContain('busy');
    expect(day.uncovered[0]?.candidates.find((c) => c.teacherId === 'busy')?.freed).toBe(true);
    expect(ids?.indexOf('busy')).toBeLessThan(ids?.indexOf('bianchi') ?? -1);
  });

  it('follows the school order of criteria and of the types of hours at disposal', () => {
    const input = school({
      teachers: [...school().teachers, { id: 'pot', name: 'Prof. Potenziamento' }],
      availabilityTypes: [
        { id: 'project', name: 'Progetto' },
        { id: 'enh', name: 'Potenziamento' },
      ],
      availability: [
        { teacherId: 'disp', weekday: 4, slot: 2, typeId: 'enh' },
        { teacherId: 'pot', weekday: 4, slot: 2, typeId: 'project' },
      ],
    });
    expect(
      coverDay(input)
        .uncovered[0]?.candidates.map((c) => c.teacherId)
        .slice(0, 2),
    ).toEqual(['pot', 'disp']);
    // With fewest substitutions first, the one who covered less comes first.
    const fair = coverDay({
      ...input,
      criteria: ['fewest_substitutions'],
      substitutionsThisMonth: { pot: 3, disp: 0, bianchi: 1 },
    });
    expect(fair.uncovered[0]?.candidates.map((c) => c.teacherId)).toEqual([
      'disp',
      'bianchi',
      'pot',
    ]);
    expect(fair.uncovered[0]?.candidates[1]?.availableType).toBeNull();
  });

  it('moves a chosen substitute to the covered hours and does not propose them twice', () => {
    const day = coverDay(
      school({
        choices: [{ kind: 'cover', teachingId: 'rossi|4B|Italiano', slot: 2, teacherId: 'disp' }],
      }),
    );
    expect(day.uncovered).toEqual([]);
    expect(day.covered).toMatchObject([
      { className: '4ª B', slot: 2, substituteName: 'Prof. Disponibile', kind: 'cover' },
    ]);
  });

  it('drops a choice once its absence is narrowed: the substitute is free again', () => {
    const input = school({
      lessons: [...school().lessons, lesson('rossi', '3A', 1)],
      choices: [{ kind: 'cover', teachingId: 'rossi|4B|Italiano', slot: 2, teacherId: 'disp' }],
    });
    expect(coverDay(input).covered).toHaveLength(1);
    // Rossi is now absent only in the 1st hour: the choice of the 2nd no longer holds.
    const narrowed = coverDay({
      ...input,
      absences: [{ teacherId: 'rossi', fromSlot: 1, toSlot: 1 }],
    });
    expect(narrowed.covered).toEqual([]);
    // Nor does a late entry of a class whose hour is no longer to cover move the class.
    const late = coverDay({
      ...input,
      absences: [{ teacherId: 'rossi', fromSlot: 1, toSlot: 1 }],
      choices: [{ kind: 'late_entry', teachingId: 'rossi|4B|Italiano', slot: 2 }],
    });
    expect(late.classChanges).toEqual([]);
  });

  it('leaves a class with its co-teacher', () => {
    const input = school({
      lessons: [...school().lessons, lesson('bianchi', '4B', 2, { subjectName: 'Storia' })],
    });
    expect(coverDay(input).uncovered).toEqual([]);
  });

  it('marks two hours of the same slot with one candidate as contested', () => {
    const input = school({
      teachers: [...school().teachers, { id: 'verdi', name: 'Prof. Verdi' }],
      lessons: [
        lesson('rossi', '4B', 2),
        lesson('verdi', '3A', 2),
        lesson('bianchi', '4B', 1),
        lesson('busy', '3A', 3),
      ],
      availability: [],
      absences: [
        { teacherId: 'rossi', fromSlot: null, toSlot: null },
        { teacherId: 'verdi', fromSlot: null, toSlot: null },
        { teacherId: 'bianchi', fromSlot: null, toSlot: null },
        { teacherId: 'busy', fromSlot: null, toSlot: null },
      ],
    });
    const day = coverDay(input);
    const slot2 = day.uncovered.filter((h) => h.slot === 2);
    expect(slot2.map((h) => h.candidates.map((c) => c.teacherId))).toEqual([['disp'], ['disp']]);
    expect(slot2.every((h) => h.contested)).toBe(true);
  });

  it('offers a late entry on the first hour and an anticipation by who has the last one', () => {
    const input = school({
      lessons: [lesson('rossi', '4B', 1), lesson('bianchi', '4B', 2, { subjectName: 'Storia' })],
      availability: [],
    });
    const [hour] = coverDay(input).uncovered;
    expect(hour).toMatchObject({ slot: 1, lateEntry: true, earlyExit: false });
    expect(hour?.anticipations).toMatchObject([
      { teacherId: 'bianchi', movedSlot: 2, subjectName: 'Storia' },
    ]);
    const anticipated = coverDay({
      ...input,
      choices: [
        {
          kind: 'anticipation',
          teachingId: 'rossi|4B|Italiano',
          slot: 1,
          teacherId: 'bianchi',
          movedSlot: 2,
        },
      ],
    });
    expect(anticipated.covered[0]).toMatchObject({ kind: 'anticipation', movedSlot: 2 });
    expect(anticipated.classChanges).toMatchObject([
      { className: '4ª B', kind: 'early_exit', atSlot: 1 },
    ]);
    const late = coverDay({
      ...input,
      choices: [{ kind: 'late_entry', teachingId: 'rossi|4B|Italiano', slot: 1 }],
    });
    expect(late.resolved).toMatchObject([{ kind: 'late_entry', slot: 1 }]);
    expect(late.classChanges).toMatchObject([{ kind: 'late_entry', atSlot: 2 }]);
    // The school that does not move classes is offered none of it.
    const strict = coverDay({
      ...input,
      options: {
        anticipations: false,
        lateEntries: false,
        earlyExits: false,
        notifyFamilies: false,
        anticipationSignature: 'own_subject',
      },
    });
    expect(strict.uncovered[0]).toMatchObject({ lateEntry: false, anticipations: [] });
  });

  it('keeps to one plesso and its teachers', () => {
    const input = school({
      classes: [
        { id: '4B', name: '4ª B', section: 'B', campusId: 'north' },
        { id: '3A', name: '3ª A', section: 'A', campusId: 'south' },
      ],
    });
    expect(coverDay({ ...input, campusId: 'south' }).uncovered).toEqual([]);
    const north = coverDay({ ...input, campusId: 'north' });
    // Bianchi teaches only in the south: not proposed in the north; Disponibile has no class.
    expect(north.uncovered[0]?.candidates.map((c) => c.teacherId)).toEqual(['disp']);
  });
});

describe('the pieces shared with the register', () => {
  it('reads what own lessons leave of an hour', () => {
    const l = { classGroupId: 'c', support: false, away: false, followedAway: false };
    expect(teacherHourState([], 'c')).toBe('free');
    expect(teacherHourState([{ ...l, away: true }], 'c')).toBe('freed');
    expect(teacherHourState([l], 'c')).toBe('busy');
    expect(teacherHourState([{ ...l, support: true }], 'c')).toBe('in_class');
    expect(teacherHourState([{ ...l, support: true, classGroupId: 'd' }], 'c')).toBe('busy');
    expect(teacherHourState([{ ...l, support: true, followedAway: true }], 'c')).toBe('followed');
  });

  it('keeps the class with a co-teacher of the same kind only', () => {
    const others = [{ teachingId: 'a', teacherId: 'x', support: true }];
    expect(coTeacherCovers(others, 'b', () => false, false)).toBe(false);
    expect(coTeacherCovers(others, 'b', () => false, true)).toBe(true);
    expect(coTeacherCovers(others, 'b', () => true, true)).toBe(false);
  });

  it('says where a teacher is around the hour', () => {
    expect(hourPosition([{ slot: 1, campusId: 'n' }], 2, 's', 2)).toEqual({
      atSchool: true,
      campusChange: true,
      checkCampus: false,
    });
    expect(hourPosition([{ slot: 5, campusId: 'n' }], 2, 's', 2)).toEqual({
      atSchool: false,
      campusChange: false,
      checkCampus: true,
    });
  });
});
