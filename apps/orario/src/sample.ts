import {
  emptyWorkbook,
  type TimetableWorkbook,
  type WorkbookPost,
  type WorkbookTeacher,
} from '@registro/domain/src/timetable-workbook';

/**
 * An invented school to try the tool: a liceo scientifico in two campuses, six classes, sixteen
 * teachers, labs and two gyms. Every name is made up; no real school, teacher or address.
 * Loaded from «Carica un esempio»; the person changes or empties it as they like.
 */
export function sampleWorkbook(): TimetableWorkbook {
  const base = emptyWorkbook();
  const teacher = (id: string, name: string, extra: Partial<WorkbookTeacher> = {}) => ({
    id,
    name,
    email: `${name.split(' ')[0]?.toLowerCase()}@valleverde.example.it`,
    unavailable: [],
    daysOff: [],
    maxPerDay: null,
    maxGapsPerDay: null,
    freeDayAmong: [],
    startFrom: null,
    endBy: null,
    ...extra,
  });
  const teachers: WorkbookTeacher[] = [
    teacher('d1', 'Ardenghi Marta', { freeDayAmong: [1, 6] }),
    teacher('d2', 'Bellandi Ugo', { startFrom: 2 }),
    teacher('d3', 'Corsini Elena', { maxGapsPerDay: 1 }),
    teacher('d4', 'Dalmasso Pietro', { freeDayAmong: [6] }),
    teacher('d5', 'Esposti Giulia', { daysOff: [3] }),
    teacher('d6', 'Fabbrini Carlo', { endBy: 5 }),
    teacher('d7', 'Gherardi Sonia', {
      // Part time at another school on Tuesday and Thursday mornings.
      unavailable: [1, 2, 3].flatMap((slot) => [
        { day: 2, slot },
        { day: 4, slot },
      ]),
    }),
    teacher('d8', 'Iacoponi Laura', { maxGapsPerDay: 2 }),
    teacher('d9', 'Lanfranchi Nora'),
    teacher('d10', 'Mezzadri Ivo', { freeDayAmong: [1, 2] }),
    teacher('d11', 'Nardella Bruno', { maxGapsPerDay: 1 }),
    teacher('d12', 'Orsatti Paola'),
    teacher('d13', 'Pancaldi Rita'),
    teacher('d14', 'Quaglieri Tito'),
    teacher('d15', 'Rinaldini Ada'),
    teacher('d16', 'Sacconi Dario'),
  ];
  const subjects = [
    ['m1', 'Lingua e letteratura italiana'],
    ['m2', 'Lingua e cultura latina'],
    ['m3', 'Storia e geografia'],
    ['m4', 'Storia'],
    ['m5', 'Filosofia'],
    ['m6', 'Lingua e cultura inglese'],
    ['m7', 'Matematica'],
    ['m8', 'Fisica'],
    ['m9', 'Scienze naturali'],
    ['m10', 'Disegno e storia dell’arte'],
    ['m11', 'Scienze motorie e sportive'],
    ['m12', 'Religione cattolica'],
    ['m13', 'Attività alternativa'],
  ].map(([id, name]) => ({ id: id as string, name: name as string }));
  const classes = [
    ['c1', '1A', 'p1'],
    ['c2', '2A', 'p1'],
    ['c3', '3A', 'p1'],
    ['c4', '1B', 'p2'],
    ['c5', '2B', 'p2'],
    ['c6', '3B', 'p2'],
  ].map(([id, name, campusId]) => ({
    id: id as string,
    name: name as string,
    campusId: campusId as string,
    maxPerDay: null,
  }));
  const rooms = [
    { id: 'a1', name: 'Laboratorio di scienze', kind: 'laboratorio', campusId: 'p1' },
    { id: 'a2', name: 'Palestra centrale', kind: 'palestra', campusId: 'p1' },
    { id: 'a3', name: 'Palestra di via dei Tigli', kind: 'palestra', campusId: 'p2' },
    { id: 'a4', name: 'Aula di disegno', kind: 'laboratorio', campusId: 'p2' },
  ];
  const posts: WorkbookPost[] = [];
  const post = (
    classId: string,
    subjectId: string,
    teacherId: string,
    weeklyHours: number,
    extra: Partial<WorkbookPost> = {},
  ) =>
    posts.push({
      id: `k${posts.length + 1}`,
      kind: 'curricular',
      classId,
      subjectId,
      teacherId,
      group: null,
      weeklyHours,
      blockSize: null,
      maxPerDay: null,
      roomIds: [],
      ...extra,
    });
  // First two years: 27 hours; third year: 30.
  const biennio = (cls: string, letters: string, geo: string, math: string, english: string) => {
    post(cls, 'm1', letters, 4);
    post(cls, 'm2', letters, 3);
    post(cls, 'm3', geo, 3);
    post(cls, 'm6', english, 3);
    post(cls, 'm7', math, 5);
    post(cls, 'm8', math, 2);
  };
  biennio('c1', 'd1', 'd1', 'd5', 'd8');
  biennio('c2', 'd1', 'd3', 'd5', 'd8');
  biennio('c4', 'd2', 'd2', 'd6', 'd8');
  biennio('c5', 'd2', 'd4', 'd6', 'd9');
  for (const [cls, math, english] of [
    ['c3', 'd5', 'd8'],
    ['c6', 'd6', 'd9'],
  ] as const) {
    post(cls, 'm1', 'd3', 4);
    post(cls, 'm2', 'd3', 3);
    post(cls, 'm4', 'd4', 2);
    post(cls, 'm5', 'd4', 3);
    post(cls, 'm6', english, 3);
    post(cls, 'm7', math, 4);
    post(cls, 'm8', 'd7', 3);
  }
  for (const c of classes) {
    const third = c.name.startsWith('3');
    const north = c.campusId === 'p1';
    post(c.id, 'm9', 'd10', third ? 3 : 2, third && north ? { roomIds: ['a1'] } : {});
    post(c.id, 'm10', 'd11', 2, { blockSize: 2, ...(north ? {} : { roomIds: ['a4'] }) });
    post(c.id, 'm11', north ? 'd12' : 'd13', 2, {
      blockSize: 2,
      roomIds: [north ? 'a2' : 'a3'],
    });
    post(c.id, 'm12', 'd14', 1, { kind: 'religion' });
  }
  // Religion and its alternative at the same hour in 1A: the students choose one.
  post('c1', 'm13', 'd15', 1);
  const religion1A = posts.find((p) => p.classId === 'c1' && p.subjectId === 'm12')?.id as string;
  const alternative1A = posts[posts.length - 1]?.id as string;
  // Physics of 3B with a teacher of its own: Gherardi is part time.
  const physics3B = posts.find((p) => p.classId === 'c6' && p.subjectId === 'm8');
  if (physics3B) physics3B.teacherId = 'd16';
  return {
    ...base,
    title: 'Liceo scientifico Valle Verde 2026/27 (esempio)',
    settings: {
      ...base.settings,
      days: [1, 2, 3, 4, 5, 6],
      morningSlots: 5,
      afternoonDays: [],
      afternoonSlots: 0,
      profile: 'liceo',
      acceptsWishes: true,
      campusTravelSlots: 1,
    },
    campuses: [
      { id: 'p1', name: 'Sede centrale' },
      { id: 'p2', name: 'Succursale di via dei Tigli' },
    ],
    classes,
    subjects,
    teachers,
    rooms,
    posts,
    parallelSets: [
      {
        id: 's1',
        name: 'Religione o attività alternativa 1A',
        postIds: [religion1A, alternative1A],
      },
    ],
  };
}
