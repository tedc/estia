import { describe, expect, it, vi } from 'vitest';
import { csvRecords, toCsv } from './csv';
import { describeViolation, swapHours } from './timetable-drafts';
import { solveTimetable } from './timetable-solver';
import {
  draftHoursOf,
  emptyWorkbook,
  hoursOfPlacements,
  importPostsSheet,
  importTeachersSheet,
  importTimetableRows,
  POSTS_SHEET_COLUMNS,
  placementsFromDraftHours,
  placementsOfHours,
  postsSheetRows,
  prepareWorkbook,
  TEACHERS_SHEET_COLUMNS,
  TIMETABLE_EXPORT_COLUMNS,
  type TimetableWorkbook,
  teachersSheetRows,
  timetableGrid,
  timetableRows,
  workbookFromRegister,
  workbookNames,
  workbookProblems,
} from './timetable-workbook';

vi.setConfig({ testTimeout: 30_000 });

/** The sheet of the posts of an invented school: two classes in two campuses, 12 hours each. */
const POSTS_SHEET = [
  'classe;materia;docente;ore;blocco;max_giorno;aule;gruppo;compresenza;plesso',
  '1A;Italiano;Rossi Anna;4;;;;;;Centrale',
  '1A;Matematica;Bianchi Luca;3;;;;;;Centrale',
  '1A;Scienze motorie;Verdi Carla;2;2;;Palestra;;;Centrale',
  '1A;Informatica;Neri Paolo;3;;;;;;Centrale',
  '1B;Italiano;Gallo Sara;4;;;;;;Succursale',
  '1B;Matematica;Bianchi Luca;3;;;;;;Succursale',
  '1B;Scienze motorie;Verdi Carla;2;2;;Palestra B;;;Succursale',
  '1B;Informatica;Neri Paolo;3;;;Laboratorio B;;;Succursale',
].join('\n');

const TEACHERS_SHEET = [
  'docente;email;giorni_liberi;max_giorno;max_buche;giorno_libero_fra;ingresso_dalla;uscita_entro',
  'Bianchi Luca;l.bianchi@scuola.example.it;;;1;;;',
  'Neri Paolo;p.neri@scuola.example.it;mer;;;;;',
  'Rossi Anna;;;;;lun ven;;',
].join('\n');

function schoolWorkbook(): TimetableWorkbook {
  const base: TimetableWorkbook = {
    ...emptyWorkbook(),
    title: 'Orario di prova',
    settings: {
      ...emptyWorkbook().settings,
      days: [1, 2, 3, 4, 5],
      morningSlots: 4,
      campusTravelSlots: 1,
    },
  };
  const posts = importPostsSheet(base, csvRecords(POSTS_SHEET).records);
  expect(posts.messages).toEqual([]);
  const teachers = importTeachersSheet(posts.workbook, csvRecords(TEACHERS_SHEET).records);
  expect(teachers.messages).toEqual([]);
  return teachers.workbook;
}

describe('the sheets of the posts and teachers (ORA-7)', () => {
  it('adds classes, subjects, teachers, rooms and campuses by name', () => {
    const wb = schoolWorkbook();
    expect(wb.classes.map((c) => c.name)).toEqual(['1A', '1B']);
    expect(wb.campuses.map((c) => c.name)).toEqual(['Centrale', 'Succursale']);
    expect(wb.teachers.map((t) => t.name)).toEqual([
      'Rossi Anna',
      'Bianchi Luca',
      'Verdi Carla',
      'Neri Paolo',
      'Gallo Sara',
    ]);
    expect(wb.rooms.map((r) => [r.name, r.kind])).toEqual([
      ['Palestra', 'palestra'],
      ['Palestra B', 'palestra'],
      ['Laboratorio B', 'laboratorio'],
    ]);
    expect(wb.posts).toHaveLength(8);
    const neri = wb.teachers.find((t) => t.name === 'Neri Paolo');
    expect(neri).toMatchObject({ email: 'p.neri@scuola.example.it', daysOff: [3] });
    expect(wb.teachers.find((t) => t.name === 'Bianchi Luca')?.maxGapsPerDay).toBe(1);
    expect(wb.teachers.find((t) => t.name === 'Rossi Anna')?.freeDayAmong).toEqual([1, 5]);
    expect(workbookProblems(wb)).toEqual([]);
  });

  it('writes the same sheets back, which read again give the same work', () => {
    const wb = schoolWorkbook();
    const posts = toCsv([[...POSTS_SHEET_COLUMNS], ...postsSheetRows(wb)]);
    const teachers = toCsv([[...TEACHERS_SHEET_COLUMNS], ...teachersSheetRows(wb)]);
    const again = importTeachersSheet(
      importPostsSheet({ ...emptyWorkbook(), settings: wb.settings }, csvRecords(posts).records)
        .workbook,
      csvRecords(teachers).records,
    ).workbook;
    expect(again.posts).toEqual(wb.posts);
    expect(again.teachers).toEqual(wb.teachers);
    expect(again.rooms).toEqual(wb.rooms);
  });

  it('says which rows it left out and why', () => {
    const { messages, added } = importPostsSheet(
      emptyWorkbook(),
      csvRecords('classe;materia;docente;ore\n1A;Italiano;;4\n1A;Storia;Rossi;99\n1A;Arte;Blu;2')
        .records,
    );
    expect(added).toBe(1);
    expect(messages).toEqual(['Riga 2: manca il docente.', 'Riga 3: le ore vanno da 1 a 40.']);
    const t = importTeachersSheet(
      emptyWorkbook(),
      csvRecords('docente;giorni_liberi;max_buche\nRossi;domenica;\nBlu;;9').records,
    );
    expect(t.messages).toEqual([
      'Riga 2: un giorno libero non è un giorno.',
      'Riga 3: le ore buche vanno da 0 a 6.',
    ]);
  });
});

describe('the round trip: file → timetable → file', () => {
  it('generates with the tool’s rules, exports the sheet and reads it back the same', () => {
    const wb = schoolWorkbook();
    const prepared = prepareWorkbook(wb, { seed: 3, iterations: 60_000 });
    expect(prepared.problems).toEqual([]);
    expect(prepared.input.campusTravelSlots).toBe(1);
    expect(prepared.input.classes.map((c) => c.campusId)).toEqual(['p1', 'p2']);
    // Wednesday off for Neri: every hour of the day is away.
    const neri = wb.teachers.find((t) => t.name === 'Neri Paolo')?.id;
    expect(
      prepared.input.teachers.find((t) => t.id === neri)?.unavailable?.filter((u) => u.day === 3),
    ).toHaveLength(4);
    const result = solveTimetable(prepared.input);
    expect(result.setup).toEqual([]);
    expect(result.violations).toEqual([]);

    const hours = hoursOfPlacements(result.placements, prepared.lessonPosts);
    const rows = timetableRows(wb, prepared, result.placements);
    expect(rows).toHaveLength(24);
    // The register imports the teacher by email, when the work has it.
    expect(rows.some((r) => r[4] === 'l.bianchi@scuola.example.it')).toBe(true);
    const csv = toCsv([TIMETABLE_EXPORT_COLUMNS, ...rows]);
    const back = importTimetableRows(wb, csvRecords(csv).records);
    expect(back.messages).toEqual([]);
    const key = (h: { posts: string[]; day: number; slot: number; roomId: string | null }) =>
      `${h.posts.join('+')}@${h.day}.${h.slot}.${h.roomId}`;
    expect(back.hours.map(key).sort()).toEqual(hours.map(key).sort());

    // And through the JSON file of the work.
    const saved: TimetableWorkbook = JSON.parse(
      JSON.stringify({
        ...wb,
        timetable: {
          seed: 3,
          iterations: 60_000,
          hours,
          locked: [],
          generatedAt: '2026-11-20T10:00:00.000Z',
          edited: false,
        },
      }),
    );
    const again = prepareWorkbook(saved, { seed: 3, iterations: 0 });
    const restored = placementsOfHours(saved.timetable?.hours ?? [], again.lessonPosts);
    expect(restored.lost).toBe(0);
    expect(restored.placements).toHaveLength(result.placements.length);
  });

  it('keeps the locked hours where they are when it generates again', () => {
    const wb = schoolWorkbook();
    const first = prepareWorkbook(wb, { seed: 1, iterations: 30_000 });
    const result = solveTimetable(first.input);
    const classA = wb.classes[0]?.id as string;
    const lessonOf = new Map(first.input.lessons.map((l) => [l.id, l]));
    const monday1 = result.placements.find(
      (p) => p.day === 1 && p.slot === 1 && lessonOf.get(p.lessonId)?.classId === classA,
    );
    const locked = {
      ...wb,
      timetable: {
        seed: 1,
        iterations: 30_000,
        hours: hoursOfPlacements(result.placements, first.lessonPosts),
        locked: [{ classId: classA, day: 1, slot: 1 }],
        generatedAt: '2026-11-20T10:00:00.000Z',
        edited: false,
      },
    };
    const second = prepareWorkbook(locked, { seed: 99, iterations: 30_000 });
    expect(second.input.fixed).toEqual([{ lessonId: monday1?.lessonId, day: 1, slot: 1 }]);
    const regenerated = solveTimetable(second.input);
    expect(
      regenerated.placements.find(
        (p) => p.day === 1 && p.slot === 1 && lessonOf.get(p.lessonId)?.classId === classA,
      )?.lessonId,
    ).toBe(monday1?.lessonId);
  });

  it('changes by hand with the register’s conflict check', () => {
    const wb = schoolWorkbook();
    const prepared = prepareWorkbook(wb, { seed: 3, iterations: 60_000 });
    const result = solveTimetable(prepared.input);
    const neri = wb.teachers.find((t) => t.name === 'Neri Paolo')?.id as string;
    const lessons = new Map(prepared.input.lessons.map((l) => [l.id, l]));
    // An hour of Neri's to Wednesday, his day off: refused, with the reason.
    const hisHour = result.placements.find((p) =>
      lessons.get(p.lessonId)?.teacherIds.includes(neri),
    );
    if (!hisHour) throw new Error('no hour of Neri');
    const classId = lessons.get(hisHour.lessonId)?.classId as string;
    const wednesday = result.placements.find(
      (p) =>
        p.day === 3 &&
        lessons.get(p.lessonId)?.classId === classId &&
        !lessons.get(p.lessonId)?.teacherIds.includes(neri),
    );
    if (!wednesday) throw new Error('no hour on Wednesday');
    const outcome = swapHours(
      prepared.input,
      result.placements,
      [],
      { classId, day: hisHour.day, slot: hisHour.slot },
      { day: 3, slot: wednesday.slot },
    );
    expect(outcome.ok).toBe(false);
    if (outcome.ok || outcome.problem !== 'breaks_rules') throw new Error('expected a refusal');
    const names = workbookNames(wb, prepared);
    expect(outcome.broken.map((v) => describeViolation(v, names)).join(' ')).toContain(
      'Neri Paolo messo mercoledì',
    );
  });

  it('draws the week of a class, a teacher and a room', () => {
    const wb = schoolWorkbook();
    const prepared = prepareWorkbook(wb, { seed: 3, iterations: 60_000 });
    const { placements } = solveTimetable(prepared.input);
    const classGrid = timetableGrid(wb, prepared, placements, {
      kind: 'class',
      id: wb.classes[0]?.id as string,
    });
    expect(classGrid.hours).toBe(12);
    expect(classGrid.days).toEqual([1, 2, 3, 4, 5]);
    expect(classGrid.slots).toBe(4);
    const bianchi = wb.teachers.find((t) => t.name === 'Bianchi Luca')?.id as string;
    const teacherGrid = timetableGrid(wb, prepared, placements, { kind: 'teacher', id: bianchi });
    expect(teacherGrid.hours).toBe(6);
    expect(Object.values(teacherGrid.cells).every((c) => c.length === 1)).toBe(true);
    const gym = wb.rooms.find((r) => r.name === 'Palestra')?.id as string;
    const roomGrid = timetableGrid(wb, prepared, placements, { kind: 'room', id: gym });
    expect(roomGrid.hours).toBe(2);
    expect(Object.values(roomGrid.cells)[0]?.[0]?.title).toBe('1A');
  });
});

describe('with the register (PRV-2)', () => {
  const planning = {
    schoolYearId: 'sy_1',
    settings: {
      days: [1, 2],
      morningSlots: 3,
      afternoonDays: [],
      afternoonSlots: 0,
      profile: 'liceo' as const,
      acceptsWishes: false,
      wishKinds: ['free_day' as const],
      weights: null,
    },
    posts: [
      ['tch_1', '1ª A', 'Italiano', 'usr_a', 3],
      ['tch_2', '1ª A', 'Matematica', 'usr_b', 3],
      ['tch_3', '1ª B', 'Italiano', 'usr_a', 3],
      ['tch_4', '1ª B', 'Matematica', 'usr_c', 3],
    ].map(([id, cls, subject, teacher, hours]) => ({
      teachingId: id as string,
      kind: 'curricular',
      classGroupId: cls === '1ª A' ? 'cls_a' : 'cls_b',
      className: cls as string,
      subjectId: subject === 'Italiano' ? 'sub_ita' : 'sub_mat',
      subjectName: subject as string,
      teacherId: teacher as string,
      teacherName: `Docente ${teacher}`,
      studyGroupId: null,
      studyGroupName: null,
      load: { weeklyHours: hours as number, blockSize: null, maxPerDay: null, roomIds: [] },
    })),
    teachers: ['usr_a', 'usr_b', 'usr_c'].map((id) => ({
      teacherId: id,
      name: `Docente ${id}`,
      terms: null,
    })),
    rooms: [],
    parallelSets: [],
  };

  it('reads the register’s year, sends the timetable by posts, and the register finds it again', () => {
    const { workbook, withoutHours } = workbookFromRegister(planning, 'Dal registro');
    expect(withoutHours).toBe(0);
    expect(workbook.register).toEqual({ schoolYearId: 'sy_1' });
    expect(workbook.classes.map((c) => c.id)).toEqual(['cls_a', 'cls_b']);
    const prepared = prepareWorkbook(workbook, { seed: 2, iterations: 20_000 });
    const result = solveTimetable(prepared.input);
    expect(result.ok).toBe(true);
    const sent = draftHoursOf(prepared, result.placements);
    expect(sent).toHaveLength(12);
    expect(sent.every((h) => h.teachingIds.length === 1)).toBe(true);
    // The register prepares its own input from its data and checks the hours against it.
    const registerSide = prepareWorkbook(workbook, { seed: 0, iterations: 0 });
    const back = placementsFromDraftHours(registerSide.input, registerSide.lessonPosts, sent);
    expect(back.ok).toBe(true);
    if (back.ok) expect(back.placements).toHaveLength(12);
  });

  it('refuses hours that are not the register’s lessons, or not all of them', () => {
    const { workbook } = workbookFromRegister(planning, 'Dal registro');
    const prepared = prepareWorkbook(workbook, { seed: 0, iterations: 0 });
    const back = placementsFromDraftHours(prepared.input, prepared.lessonPosts, [
      { classGroupId: 'cls_a', teachingIds: ['tch_9'], day: 1, slot: 1 },
      { classGroupId: 'cls_b', teachingIds: ['tch_1'], day: 1, slot: 1 },
    ]);
    expect(back.ok).toBe(false);
    if (!back.ok)
      expect(back.problems.map((p) => p.kind)).toEqual([
        'unknown_lesson',
        'wrong_class',
        'hours_mismatch',
        'hours_mismatch',
        'hours_mismatch',
        'hours_mismatch',
      ]);
  });
});
