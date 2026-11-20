/**
 * The work of the tool «Orario» (TOOL-1): the data of a timetable as a person writes them, with
 * names, outside the register (a file, the browser), and its way to the generator (ORA-1). The
 * same rules as the register: the data become the posts, terms and settings of
 * `prepareSolverInput`, the generator is `solveTimetable`, the changes by hand `swapHours`. What
 * the tool adds is said here and is a choice of whoever fills the work, never a constant:
 * campuses with the free hours to travel, the most gaps a teacher accepts, whole days off.
 *
 * The generated timetable is kept by teaching posts, not by the lessons of one run: a lesson is
 * the same when it has the same posts, so the hours survive a change of data that does not touch
 * them (as `carryLocks` does in the register).
 */

import type { DraftHour, PreparationProblem, ReportNames } from './timetable-drafts';
import { type PlanningPost, type PlanningTerms, prepareSolverInput } from './timetable-drafts';
import { solverWeekOf, teachingLoadProblem, weekSettingsProblem } from './timetable-planning';
import {
  type FixedPlacement,
  type Placement,
  type SchoolProfile,
  type SolverInput,
  type SolverWeights,
  slotsOfDay,
} from './timetable-solver';
import type { WishKind } from './timetable-wishes';

export const WORKBOOK_POST_KINDS = ['curricular', 'lab_codocent', 'religion'] as const;
export type WorkbookPostKind = (typeof WORKBOOK_POST_KINDS)[number];

export interface WorkbookSettings {
  days: number[];
  morningSlots: number;
  afternoonDays: number[];
  afternoonSlots: number;
  profile: SchoolProfile;
  /** Whether the teachers' wishes (desiderata) count. */
  acceptsWishes: boolean;
  /** The kinds of wish that count. */
  wishKinds: WishKind[];
  /** The school's weights over those of its profile; null = the profile's. */
  weights: Partial<SolverWeights> | null;
  /** Free hours to change campus on a day; null = no rule (one campus, or near ones). */
  campusTravelSlots: number | null;
}

export interface WorkbookCampus {
  id: string;
  name: string;
}

export interface WorkbookClass {
  id: string;
  /** «1A», «4ª B»: the register reads «4B» or «4ª B». */
  name: string;
  campusId: string | null;
  maxPerDay: number | null;
}

export interface WorkbookSubject {
  id: string;
  name: string;
}

export interface WorkbookTeacher {
  id: string;
  name: string;
  /** For the file the register imports (its `docente` column); null = the name. */
  email: string | null;
  /** Hours the teacher is not at this school: hard. */
  unavailable: { day: number; slot: number }[];
  /** Whole days the teacher is not at this school (another school, part time): hard. */
  daysOff: number[];
  maxPerDay: number | null;
  /** The most gaps (ore buche) a day: hard; null = gaps are only a preference. */
  maxGapsPerDay: number | null;
  /** Wishes (desiderata), when the work takes them. */
  freeDayAmong: number[];
  startFrom: number | null;
  endBy: number | null;
}

export interface WorkbookRoom {
  id: string;
  name: string;
  /** Free words of the school: «laboratorio», «palestra», «aula magna». */
  kind: string;
  campusId: string | null;
}

/** A teaching post (cattedra): a teacher, a subject, a class and its weekly hours. */
export interface WorkbookPost {
  id: string;
  kind: WorkbookPostKind;
  classId: string;
  subjectId: string;
  teacherId: string;
  /** A group of students (religion, a language of open classes): the same name and subject in
   * more classes are at the same hours. */
  group: string | null;
  weeklyHours: number;
  /** 1 single hours, 2 or 3 consecutive hours (a laboratory). */
  blockSize: number | null;
  maxPerDay: number | null;
  /** The rooms it may use, one per hour; none = the classroom. */
  roomIds: string[];
}

/** Posts held at the same hours, chosen by the school (religion and its alternative). */
export interface WorkbookParallelSet {
  id: string;
  name: string;
  postIds: string[];
}

/** An hour of the generated timetable, by its teaching posts. */
export interface WorkbookHour {
  posts: string[];
  day: number;
  slot: number;
  roomId: string | null;
}

export interface WorkbookTimetable {
  seed: number;
  iterations: number;
  hours: WorkbookHour[];
  /** Hours the person locked: they stay where they are when the timetable is generated again. */
  locked: DraftHour[];
  /** ISO time of the generation. */
  generatedAt: string;
  /** Whether a person changed it by hand after the generation. */
  edited: boolean;
}

export interface TimetableWorkbook {
  title: string;
  settings: WorkbookSettings;
  campuses: WorkbookCampus[];
  classes: WorkbookClass[];
  subjects: WorkbookSubject[];
  teachers: WorkbookTeacher[];
  rooms: WorkbookRoom[];
  posts: WorkbookPost[];
  parallelSets: WorkbookParallelSet[];
  timetable: WorkbookTimetable | null;
  /** The year of the register the data came from, to send the timetable back as a draft. */
  register: { schoolYearId: string } | null;
}

/** A new work: the starting values are a common week, each one changes in the work. */
export function emptyWorkbook(): TimetableWorkbook {
  return {
    title: '',
    settings: {
      days: [1, 2, 3, 4, 5],
      morningSlots: 6,
      afternoonDays: [],
      afternoonSlots: 0,
      profile: 'liceo',
      acceptsWishes: true,
      wishKinds: ['free_day', 'start_from', 'end_by'],
      weights: null,
      campusTravelSlots: null,
    },
    campuses: [],
    classes: [],
    subjects: [],
    teachers: [],
    rooms: [],
    posts: [],
    parallelSets: [],
    timetable: null,
    register: null,
  };
}

/** A new id for a row of the work, `<prefix><n>`, never one already there. */
export function nextWorkbookId(prefix: string, existing: readonly { id: string }[]): string {
  const taken = new Set(existing.map((e) => e.id));
  let n = existing.length + 1;
  while (taken.has(`${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
}

export const TIMETABLE_DAY_NAMES = [
  '',
  'lunedì',
  'martedì',
  'mercoledì',
  'giovedì',
  'venerdì',
  'sabato',
];
export const TIMETABLE_DAY_SHORT = ['', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];

const WEEK_MESSAGES: Record<NonNullable<ReturnType<typeof weekSettingsProblem>>, string> = {
  no_days: 'La settimana non ha giorni di scuola.',
  bad_day: 'Un giorno della settimana non è valido.',
  duplicate_day: 'Un giorno della settimana è ripetuto.',
  bad_morning: 'Le ore del mattino vanno da 1 a 8.',
  afternoon_outside_week: 'Un pomeriggio è in un giorno senza scuola.',
  afternoon_without_slots: 'Ci sono pomeriggi ma senza ore.',
  slots_without_afternoon: 'Ci sono ore del pomeriggio ma nessun giorno con il pomeriggio.',
  too_many_slots: 'Mattino e pomeriggio insieme superano le 12 ore.',
};

const LOAD_MESSAGES: Record<NonNullable<ReturnType<typeof teachingLoadProblem>>, string> = {
  bad_hours: 'le ore settimanali vanno da 1 a 40',
  bad_block: 'il blocco va da 1 a 3 ore',
  bad_max_per_day: 'il massimo al giorno va da 1 a 8 ore',
  block_over_max: 'il blocco supera il massimo al giorno',
};

/**
 * What in the data stops the generator, in Italian, before it starts: the week, names and links
 * between rows, the hours of the posts. Empty when the generator can start (the generator then
 * says what does not fit).
 */
export function workbookProblems(wb: TimetableWorkbook): string[] {
  const out: string[] = [];
  const week = weekSettingsProblem(wb.settings);
  if (week) out.push(WEEK_MESSAGES[week]);
  const t = wb.settings.campusTravelSlots;
  if (t !== null && (!Number.isInteger(t) || t < 0 || t > 4))
    out.push('Le ore per cambiare plesso vanno da 0 a 4.');
  const named = (label: string, rows: readonly { id: string; name: string }[]) => {
    const seen = new Set<string>();
    for (const r of rows) {
      const name = r.name.trim().toLowerCase();
      if (!name) out.push(`${label}: una riga senza nome.`);
      else if (seen.has(name)) out.push(`${label}: «${r.name}» è ripetuto.`);
      seen.add(name);
    }
  };
  named('Plessi', wb.campuses);
  named('Classi', wb.classes);
  named('Materie', wb.subjects);
  named('Docenti', wb.teachers);
  named('Aule', wb.rooms);
  const campuses = new Set(wb.campuses.map((c) => c.id));
  for (const c of wb.classes)
    if (c.campusId && !campuses.has(c.campusId)) out.push(`${c.name}: il plesso non c’è più.`);
  const classes = new Map(wb.classes.map((c) => [c.id, c]));
  const subjects = new Map(wb.subjects.map((s) => [s.id, s]));
  const teachers = new Map(wb.teachers.map((x) => [x.id, x]));
  const rooms = new Map(wb.rooms.map((r) => [r.id, r]));
  for (const p of wb.posts) {
    const cls = classes.get(p.classId);
    const label = `${cls?.name ?? 'Classe?'}, ${subjects.get(p.subjectId)?.name ?? 'materia?'} (${teachers.get(p.teacherId)?.name ?? 'docente?'})`;
    if (!cls || !subjects.has(p.subjectId) || !teachers.has(p.teacherId))
      out.push(`${label}: la cattedra punta a una classe, materia o docente che non c’è più.`);
    const load = teachingLoadProblem(p);
    if (load) out.push(`${label}: ${LOAD_MESSAGES[load]}.`);
    for (const r of p.roomIds) {
      const room = rooms.get(r);
      if (!room) out.push(`${label}: un’aula non c’è più.`);
      else if (room.campusId && cls?.campusId && room.campusId !== cls.campusId)
        out.push(`${label}: ${room.name} è in un altro plesso.`);
    }
  }
  for (const s of wb.parallelSets)
    if (s.postIds.filter((id) => wb.posts.some((p) => p.id === id)).length < 2)
      out.push(`${s.name || 'Lezioni contemporanee'}: servono almeno due cattedre.`);
  if (wb.posts.length === 0) out.push('Non c’è ancora nessuna cattedra.');
  return out;
}

export interface PreparedWorkbook {
  input: SolverInput;
  /** The posts behind each lesson of the input. */
  lessonPosts: Record<string, string[]>;
  problems: PreparationProblem[];
}

/**
 * The input of the generator from the work: the posts, terms and settings of the register's
 * `prepareSolverInput`, then what the tool adds (campuses, most gaps, days off, the classes'
 * most hours a day, the rooms' campuses). The locked hours of the timetable become fixed hours.
 */
export function prepareWorkbook(
  wb: TimetableWorkbook,
  options: { seed: number; iterations: number; timeBudgetMs?: number },
): PreparedWorkbook {
  const week = wb.settings;
  const posts: PlanningPost[] = wb.posts.map((p) => ({
    teachingId: p.id,
    kind: p.kind,
    classGroupId: p.classId,
    subjectId: p.subjectId,
    teacherId: p.teacherId,
    studyGroupId: p.group?.trim() ? `group:${p.group.trim().toLowerCase()}` : null,
    load: {
      weeklyHours: p.weeklyHours,
      blockSize: p.blockSize,
      maxPerDay: p.maxPerDay,
      roomIds: p.roomIds,
    },
  }));
  const terms: PlanningTerms[] = wb.teachers.map((t) => ({
    teacherId: t.id,
    unavailable: unavailableOf(t, week),
    maxPerDay: t.maxPerDay,
    freeDayAmong: t.freeDayAmong,
    startFrom: t.startFrom,
    endBy: t.endBy,
  }));
  const prepared = prepareSolverInput(
    {
      days: week.days,
      morningSlots: week.morningSlots,
      afternoonDays: week.afternoonDays,
      afternoonSlots: week.afternoonSlots,
      profile: week.profile,
      acceptsWishes: week.acceptsWishes,
      wishKinds: week.wishKinds,
      weights: week.weights,
    },
    posts,
    terms,
    { seed: options.seed, iterations: options.iterations },
    wb.parallelSets.map((s) => ({ id: s.id, teachingIds: s.postIds })),
  );
  const classes = new Map(wb.classes.map((c) => [c.id, c]));
  const teachers = new Map(wb.teachers.map((t) => [t.id, t]));
  const rooms = new Map(wb.rooms.map((r) => [r.id, r]));
  const input = prepared.input;
  input.classes = input.classes.map((c) => {
    const cls = classes.get(c.id);
    return {
      id: c.id,
      ...(cls?.campusId ? { campusId: cls.campusId } : {}),
      ...(cls?.maxPerDay ? { maxPerDay: cls.maxPerDay } : {}),
    };
  });
  input.teachers = input.teachers.map((t) => {
    const most = teachers.get(t.id)?.maxGapsPerDay;
    return most === null || most === undefined ? t : { ...t, maxGapsPerDay: most };
  });
  input.rooms = (input.rooms ?? []).map((r) => {
    const room = rooms.get(r.id);
    return {
      id: r.id,
      kind: room?.kind || 'lab',
      ...(room?.campusId ? { campusId: room.campusId } : {}),
    };
  });
  if (week.campusTravelSlots !== null) input.campusTravelSlots = week.campusTravelSlots;
  if (options.timeBudgetMs !== undefined) input.timeBudgetMs = options.timeBudgetMs;
  const fixed = wb.timetable ? fixedOfLocks(wb.timetable, prepared.lessonPosts, input) : [];
  if (fixed.length > 0) input.fixed = fixed;
  return { input, lessonPosts: prepared.lessonPosts, problems: prepared.problems };
}

/** The hours away of a teacher, with the whole days off, inside the week. */
function unavailableOf(
  t: WorkbookTeacher,
  week: WorkbookSettings,
): { day: number; slot: number }[] {
  const solverWeek = solverWeekOf(week);
  const keys = new Set<string>();
  const out: { day: number; slot: number }[] = [];
  const add = (day: number, slot: number) => {
    if (!week.days.includes(day) || slot < 1 || slot > slotsOfDay(solverWeek, day)) return;
    const key = `${day}|${slot}`;
    if (keys.has(key)) return;
    keys.add(key);
    out.push({ day, slot });
  };
  for (const d of t.daysOff) for (let s = 1; s <= slotsOfDay(solverWeek, d); s++) add(d, s);
  for (const u of t.unavailable) add(u.day, u.slot);
  return out.sort((a, b) => a.day - b.day || a.slot - b.slot);
}

const postsKey = (posts: readonly string[]) => [...posts].sort().join('|');

/** The lessons of a prepared input by their posts. */
function lessonByPosts(lessonPosts: Record<string, string[]>): Map<string, string> {
  return new Map(Object.entries(lessonPosts).map(([id, posts]) => [postsKey(posts), id]));
}

/** The locked hours of a timetable as fixed hours of a new input, when their lesson is there. */
function fixedOfLocks(
  tt: WorkbookTimetable,
  lessonPosts: Record<string, string[]>,
  input: SolverInput,
): FixedPlacement[] {
  const placements = placementsOfHours(tt.hours, lessonPosts).placements;
  const classOf = new Map(input.lessons.map((l) => [l.id, l.classId]));
  const fixed: FixedPlacement[] = [];
  for (const h of tt.locked) {
    const p = placements.find(
      (x) => classOf.get(x.lessonId) === h.classId && x.day === h.day && x.slot === h.slot,
    );
    if (p) fixed.push({ lessonId: p.lessonId, day: p.day, slot: p.slot });
  }
  return fixed;
}

/** The hours of a timetable by posts, from the placements of one run. */
export function hoursOfPlacements(
  placements: readonly Placement[],
  lessonPosts: Record<string, string[]>,
): WorkbookHour[] {
  return placements.map((p) => ({
    posts: [...(lessonPosts[p.lessonId] ?? [])].sort(),
    day: p.day,
    slot: p.slot,
    roomId: p.roomId,
  }));
}

/**
 * The placements of a run from hours kept by posts: the hours whose lesson is no longer in the
 * data (a post removed or changed) come back apart.
 */
export function placementsOfHours(
  hours: readonly { posts: readonly string[]; day: number; slot: number; roomId?: string | null }[],
  lessonPosts: Record<string, string[]>,
): { placements: Placement[]; lost: number } {
  const byPosts = lessonByPosts(lessonPosts);
  const placements: Placement[] = [];
  let lost = 0;
  for (const h of hours) {
    const lessonId = byPosts.get(postsKey(h.posts));
    if (!lessonId) {
      lost += 1;
      continue;
    }
    placements.push({ lessonId, day: h.day, slot: h.slot, roomId: h.roomId ?? null });
  }
  return { placements, lost };
}

/** Names for the report, from the work: the same words as the register's. */
export function workbookNames(wb: TimetableWorkbook, prepared?: PreparedWorkbook): ReportNames {
  const classes = new Map(wb.classes.map((c) => [c.id, c.name]));
  const teachers = new Map(wb.teachers.map((t) => [t.id, t.name]));
  const rooms = new Map(wb.rooms.map((r) => [r.id, r.name]));
  const subjects = new Map(wb.subjects.map((s) => [s.id, s.name]));
  const posts = new Map(wb.posts.map((p) => [p.id, p]));
  const postOf = (id: string) => {
    const p = posts.get(id);
    return p
      ? `${classes.get(p.classId) ?? 'Classe'}, ${subjects.get(p.subjectId) ?? 'Materia'} (${teachers.get(p.teacherId) ?? 'Docente'})`
      : 'Cattedra non più presente';
  };
  return {
    classOf: (id) => classes.get(id) ?? 'Classe',
    teacherOf: (id) => teachers.get(id) ?? 'Docente',
    roomOf: (id) => rooms.get(id) ?? 'Aula',
    postOf,
    lessonOf: (id) => {
      const [first] = prepared?.lessonPosts[id] ?? [];
      return first ? postOf(first) : 'Lezione';
    },
    parallelOf: (setId) => {
      const set = prepared?.input.parallel?.find((s) => s.id === setId);
      const classOf = new Map(prepared?.input.lessons.map((l) => [l.id, l.classId]));
      const names = (set?.lessonIds ?? []).map(
        (l) => classes.get(classOf.get(l) ?? '') ?? 'Classe',
      );
      return names.length > 0
        ? `Lezioni contemporanee di ${names.join(', ')}`
        : 'Lezioni contemporanee';
    },
  };
}

/** Weekly hours of each class from its posts, against what its week holds. */
export function classLoads(
  wb: TimetableWorkbook,
): { classId: string; name: string; hours: number; capacity: number }[] {
  const prepared = prepareWorkbook(wb, { seed: 1, iterations: 0 });
  const week = solverWeekOf(wb.settings);
  return wb.classes.map((c) => {
    const hours = prepared.input.lessons
      .filter((l) => l.classId === c.id)
      .reduce((s, l) => s + l.hours, 0);
    const capacity = week.days.reduce(
      (s, d) => s + Math.min(slotsOfDay(week, d), c.maxPerDay ?? 99),
      0,
    );
    return { classId: c.id, name: c.name, hours, capacity };
  });
}

// --- The timetable as a grid: per class, per teacher, per room, to read and to print. ---

export type GridView = { kind: 'class' | 'teacher' | 'room'; id: string };

export interface GridEntry {
  /** The lesson of the hour, for a change by hand. */
  lessonId: string;
  classId: string;
  /** The subject and who teaches it (or the class, for a teacher's view). */
  title: string;
  detail: string;
  roomName: string | null;
}

export interface TimetableGrid {
  days: number[];
  /** The most hours of a day of the week. */
  slots: number;
  /** `day|slot` → what is there (more than one only for a clash or a room shared). */
  cells: Record<string, GridEntry[]>;
  /** How many hours a week the class, teacher or room has. */
  hours: number;
}

/** The week of one class, teacher or room in a timetable. */
export function timetableGrid(
  wb: TimetableWorkbook,
  prepared: PreparedWorkbook,
  placements: readonly Placement[],
  view: GridView,
): TimetableGrid {
  const week = solverWeekOf(wb.settings);
  const lessons = new Map(prepared.input.lessons.map((l) => [l.id, l]));
  const classes = new Map(wb.classes.map((c) => [c.id, c.name]));
  const subjects = new Map(wb.subjects.map((s) => [s.id, s.name]));
  const teachers = new Map(wb.teachers.map((t) => [t.id, t.name]));
  const rooms = new Map(wb.rooms.map((r) => [r.id, r.name]));
  const posts = new Map(wb.posts.map((p) => [p.id, p]));
  const cells: Record<string, GridEntry[]> = {};
  let hours = 0;
  for (const p of placements) {
    const lesson = lessons.get(p.lessonId);
    if (!lesson) continue;
    const lessonPosts = (prepared.lessonPosts[p.lessonId] ?? []).map((id) => posts.get(id));
    const shown =
      view.kind === 'class'
        ? lesson.classId === view.id
        : view.kind === 'teacher'
          ? lesson.teacherIds.includes(view.id)
          : p.roomId === view.id;
    if (!shown) continue;
    hours += 1;
    const subjectNames = [
      ...new Set(lessonPosts.map((x) => (x ? (subjects.get(x.subjectId) ?? '') : ''))),
    ].filter(Boolean);
    const teacherNames = lesson.teacherIds.map((t) => teachers.get(t) ?? 'Docente');
    const className = classes.get(lesson.classId) ?? 'Classe';
    const entry: GridEntry = {
      lessonId: p.lessonId,
      classId: lesson.classId,
      title: view.kind === 'class' ? subjectNames.join(' / ') : className,
      detail:
        view.kind === 'class'
          ? teacherNames.join(', ')
          : view.kind === 'teacher'
            ? subjectNames.join(' / ')
            : `${subjectNames.join(' / ')}, ${teacherNames.join(', ')}`,
      roomName: p.roomId ? (rooms.get(p.roomId) ?? null) : null,
    };
    const key = `${p.day}|${p.slot}`;
    cells[key] = [...(cells[key] ?? []), entry];
  }
  return {
    days: week.days,
    slots: Math.max(...week.days.map((d) => slotsOfDay(week, d))),
    cells,
    hours,
  };
}

// --- Files: the sheets of the posts and teachers in (ORA-7), the timetable out and in. ---

/** Columns of the sheet of the posts (cattedre); the first four are needed. */
export const POSTS_SHEET_COLUMNS = [
  'classe',
  'materia',
  'docente',
  'ore',
  'blocco',
  'max_giorno',
  'aule',
  'gruppo',
  'compresenza',
  'plesso',
] as const;

/** Columns of the sheet of the teachers; only `docente` is needed. */
export const TEACHERS_SHEET_COLUMNS = [
  'docente',
  'email',
  'giorni_liberi',
  'max_giorno',
  'max_buche',
  'giorno_libero_fra',
  'ingresso_dalla',
  'uscita_entro',
] as const;

/** The timetable for the register and the other registers: our `TIMETABLE_COLUMNS`, then the room. */
export const TIMETABLE_EXPORT_COLUMNS = ['classe', 'giorno', 'ora', 'materia', 'docente', 'aula'];

const DAY_WORDS: Record<string, number> = {
  lun: 1,
  lunedi: 1,
  lunedì: 1,
  mar: 2,
  martedi: 2,
  martedì: 2,
  mer: 3,
  mercoledi: 3,
  mercoledì: 3,
  gio: 4,
  giovedi: 4,
  giovedì: 4,
  ven: 5,
  venerdi: 5,
  venerdì: 5,
  sab: 6,
  sabato: 6,
};

/** A day by number (1-6) or by name («lun», «martedì»); null when not a school day. */
export function dayOfWord(text: string): number | null {
  const t = text.trim().toLowerCase();
  if (/^[1-6]$/.test(t)) return Number(t);
  return DAY_WORDS[t] ?? null;
}

const optionalInt = (text: string | undefined, min: number, max: number) => {
  const t = (text ?? '').trim();
  if (t === '') return { ok: true as const, value: null };
  const n = Number(t);
  return Number.isInteger(n) && n >= min && n <= max
    ? { ok: true as const, value: n }
    : { ok: false as const, value: null };
};

/** A list of days, «lun, mer» or «1 3»; null when a word is not a day. */
function daysOf(text: string | undefined): number[] | null {
  const words = (text ?? '').split(/[\s,;/]+/).filter(Boolean);
  const days = words.map(dayOfWord);
  if (days.some((d) => d === null)) return null;
  return [...new Set(days as number[])].sort((a, b) => a - b);
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

function findOrAdd<T extends { id: string; name: string }>(
  rows: T[],
  name: string,
  prefix: string,
  make: (id: string, name: string) => T,
): T {
  const found = rows.find((r) => sameName(r.name, name));
  if (found) return found;
  const row = make(nextWorkbookId(prefix, rows), name.trim());
  rows.push(row);
  return row;
}

export interface SheetImport {
  workbook: TimetableWorkbook;
  /** Rows read. */
  added: number;
  /** Rows left out, with the line and why, in Italian. */
  messages: string[];
}

/**
 * The sheet of the posts (cattedre) as the registers export it, one row per teacher, class and
 * subject: classes, subjects, teachers, rooms and campuses are added by name when new. The posts
 * already in the work are replaced: the sheet is the list of the year. The timetable, made with
 * the old posts, is kept until the next generation.
 */
export function importPostsSheet(
  wb: TimetableWorkbook,
  records: readonly Record<string, string>[],
): SheetImport {
  const next: TimetableWorkbook = {
    ...wb,
    campuses: [...wb.campuses],
    classes: [...wb.classes],
    subjects: [...wb.subjects],
    teachers: [...wb.teachers],
    rooms: [...wb.rooms],
    posts: [],
    parallelSets: [],
  };
  const messages: string[] = [];
  records.forEach((r, i) => {
    const line = i + 2;
    const why: string[] = [];
    const className = (r.classe ?? '').trim();
    const subjectName = (r.materia ?? '').trim();
    const teacherName = (r.docente ?? '').trim();
    if (!className) why.push('manca la classe');
    if (!subjectName) why.push('manca la materia');
    if (!teacherName) why.push('manca il docente');
    const hours = optionalInt(r.ore, 1, 40);
    if (!hours.ok || hours.value === null) why.push('le ore vanno da 1 a 40');
    const block = optionalInt(r.blocco, 1, 3);
    if (!block.ok) why.push('il blocco va da 1 a 3');
    const max = optionalInt(r.max_giorno, 1, 8);
    if (!max.ok) why.push('il massimo al giorno va da 1 a 8');
    const codocent = ['si', 'sì', 'x', '1', 'vero'].includes(
      (r.compresenza ?? '').trim().toLowerCase(),
    );
    if (why.length > 0) {
      messages.push(`Riga ${line}: ${why.join(', ')}.`);
      return;
    }
    const campusName = (r.plesso ?? '').trim();
    const campus = campusName
      ? findOrAdd(next.campuses, campusName, 'p', (id, name) => ({ id, name }))
      : null;
    const cls = findOrAdd(next.classes, className, 'c', (id, name) => ({
      id,
      name,
      campusId: campus?.id ?? null,
      maxPerDay: null,
    }));
    if (campus && !cls.campusId) cls.campusId = campus.id;
    const subject = findOrAdd(next.subjects, subjectName, 'm', (id, name) => ({ id, name }));
    const teacher = findOrAdd(next.teachers, teacherName, 'd', (id, name) => ({
      id,
      name,
      email: null,
      unavailable: [],
      daysOff: [],
      maxPerDay: null,
      maxGapsPerDay: null,
      freeDayAmong: [],
      startFrom: null,
      endBy: null,
    }));
    const roomIds = (r.aule ?? '')
      .split(/[,;/]+/)
      .map((n) => n.trim())
      .filter(Boolean)
      .map(
        (name) =>
          findOrAdd(next.rooms, name, 'a', (id, n) => ({
            id,
            name: n,
            kind: /palestr/i.test(n) ? 'palestra' : 'laboratorio',
            campusId: cls.campusId,
          })).id,
      );
    next.posts.push({
      id: nextWorkbookId('k', next.posts),
      kind: codocent
        ? 'lab_codocent'
        : /religion/i.test(subjectName) && !(r.gruppo ?? '').trim()
          ? 'religion'
          : 'curricular',
      classId: cls.id,
      subjectId: subject.id,
      teacherId: teacher.id,
      group: (r.gruppo ?? '').trim() || null,
      weeklyHours: hours.value as number,
      blockSize: block.value,
      maxPerDay: max.value,
      roomIds,
    });
  });
  return { workbook: next, added: next.posts.length, messages };
}

/**
 * The sheet of the teachers: email, days off, most hours and gaps a day, wishes. Teachers are
 * found by name; a new name is added.
 */
export function importTeachersSheet(
  wb: TimetableWorkbook,
  records: readonly Record<string, string>[],
): SheetImport {
  const teachers = wb.teachers.map((t) => ({ ...t }));
  const messages: string[] = [];
  let added = 0;
  const longest = Math.max(...wb.settings.days.map((d) => weekSlotsOfSettings(wb.settings, d)));
  records.forEach((r, i) => {
    const line = i + 2;
    const name = (r.docente ?? '').trim();
    const why: string[] = [];
    if (!name) why.push('manca il docente');
    const daysOff = daysOf(r.giorni_liberi);
    if (!daysOff) why.push('un giorno libero non è un giorno');
    const among = daysOf(r.giorno_libero_fra);
    if (!among) why.push('un giorno del desiderata non è un giorno');
    const max = optionalInt(r.max_giorno, 1, 8);
    if (!max.ok) why.push('il massimo al giorno va da 1 a 8');
    const gaps = optionalInt(r.max_buche, 0, 6);
    if (!gaps.ok) why.push('le ore buche vanno da 0 a 6');
    const start = optionalInt(r.ingresso_dalla, 1, longest);
    if (!start.ok) why.push(`l’ingresso va da 1 a ${longest}`);
    const end = optionalInt(r.uscita_entro, 1, longest);
    if (!end.ok) why.push(`l’uscita va da 1 a ${longest}`);
    if (why.length > 0) {
      messages.push(`Riga ${line}: ${why.join(', ')}.`);
      return;
    }
    let t = teachers.find((x) => sameName(x.name, name));
    if (!t) {
      t = {
        id: nextWorkbookId('d', teachers),
        name,
        email: null,
        unavailable: [],
        daysOff: [],
        maxPerDay: null,
        maxGapsPerDay: null,
        freeDayAmong: [],
        startFrom: null,
        endBy: null,
      };
      teachers.push(t);
    }
    const email = (r.email ?? '').trim().toLowerCase();
    if (email) t.email = email;
    t.daysOff = daysOff ?? [];
    t.maxPerDay = max.value;
    t.maxGapsPerDay = gaps.value;
    t.freeDayAmong = among ?? [];
    t.startFrom = start.value;
    t.endBy = end.value;
    added += 1;
  });
  return { workbook: { ...wb, teachers }, added, messages };
}

function weekSlotsOfSettings(s: WorkbookSettings, day: number): number {
  return slotsOfDay(solverWeekOf(s), day);
}

/**
 * The timetable as rows of a sheet (`TIMETABLE_EXPORT_COLUMNS`): one row per post and hour, the
 * teacher by email when the work has it (the register imports by email), the day by name.
 */
export function timetableRows(
  wb: TimetableWorkbook,
  prepared: PreparedWorkbook,
  placements: readonly Placement[],
): string[][] {
  const classes = new Map(wb.classes.map((c) => [c.id, c.name]));
  const subjects = new Map(wb.subjects.map((s) => [s.id, s.name]));
  const teachers = new Map(wb.teachers.map((t) => [t.id, t]));
  const rooms = new Map(wb.rooms.map((r) => [r.id, r.name]));
  const posts = new Map(wb.posts.map((p) => [p.id, p]));
  const rows: string[][] = [];
  for (const p of placements)
    for (const postId of prepared.lessonPosts[p.lessonId] ?? []) {
      const post = posts.get(postId);
      if (!post) continue;
      const teacher = teachers.get(post.teacherId);
      rows.push([
        classes.get(post.classId) ?? '',
        TIMETABLE_DAY_NAMES[p.day] ?? String(p.day),
        String(p.slot),
        subjects.get(post.subjectId) ?? '',
        teacher?.email || teacher?.name || '',
        p.roomId ? (rooms.get(p.roomId) ?? '') : '',
      ]);
    }
  const order = new Map(wb.classes.map((c, i) => [c.name, i]));
  return rows.sort(
    (a, b) =>
      (order.get(a[0] as string) ?? 0) - (order.get(b[0] as string) ?? 0) ||
      (dayOfWord(a[1] as string) ?? 0) - (dayOfWord(b[1] as string) ?? 0) ||
      Number(a[2]) - Number(b[2]) ||
      (a[3] as string).localeCompare(b[3] as string),
  );
}

/**
 * A timetable sheet back into the work (the file this tool or another program wrote): each row
 * finds its post by class, subject and teacher (name or email). Hours of the same lesson must say
 * all its posts; a row that finds no post is left out with its line.
 */
export function importTimetableRows(
  wb: TimetableWorkbook,
  records: readonly Record<string, string>[],
): { hours: WorkbookHour[]; messages: string[] } {
  const messages: string[] = [];
  const byHour = new Map<string, { posts: Set<string>; day: number; slot: number; room: string }>();
  records.forEach((r, i) => {
    const line = i + 2;
    const cls = wb.classes.find((c) => sameName(c.name, r.classe ?? ''));
    const subject = wb.subjects.find((s) => sameName(s.name, r.materia ?? ''));
    const who = (r.docente ?? '').trim();
    const teacher = wb.teachers.find(
      (t) => sameName(t.name, who) || (t.email && sameName(t.email, who)),
    );
    const day = dayOfWord(r.giorno ?? '');
    const slot = Number(r.ora);
    const post = wb.posts.find(
      (p) => p.classId === cls?.id && p.subjectId === subject?.id && p.teacherId === teacher?.id,
    );
    if (!post || day === null || !Number.isInteger(slot) || slot < 1) {
      messages.push(
        `Riga ${line}: nessuna cattedra con questa classe, materia e docente, o ora non valida.`,
      );
      return;
    }
    const key = `${post.classId}|${day}|${slot}`;
    const hour = byHour.get(key) ?? { posts: new Set<string>(), day, slot, room: '' };
    hour.posts.add(post.id);
    if ((r.aula ?? '').trim()) hour.room = (r.aula ?? '').trim();
    byHour.set(key, hour);
  });
  const hours = [...byHour.values()].map((h) => ({
    posts: [...h.posts].sort(),
    day: h.day,
    slot: h.slot,
    roomId: wb.rooms.find((r) => sameName(r.name, h.room))?.id ?? null,
  }));
  return { hours, messages };
}

// --- With the register (PRV-2): its data in, a draft out. ---

/** The data of a year as the register gives them to the tool (`GET /client/timetable/planning`). */
export interface RegisterPlanning {
  schoolYearId: string;
  settings: {
    days: number[];
    morningSlots: number;
    afternoonDays: number[];
    afternoonSlots: number;
    profile: SchoolProfile;
    acceptsWishes: boolean;
    wishKinds: WishKind[];
    weights: Partial<SolverWeights> | null;
  } | null;
  posts: {
    teachingId: string;
    kind: string;
    classGroupId: string;
    className: string;
    subjectId: string;
    subjectName: string;
    teacherId: string;
    teacherName: string;
    studyGroupId: string | null;
    studyGroupName: string | null;
    load: {
      weeklyHours: number;
      blockSize: number | null;
      maxPerDay: number | null;
      roomIds: string[];
    } | null;
  }[];
  teachers: {
    teacherId: string;
    name: string;
    terms: {
      unavailable: { day: number; slot: number }[];
      maxPerDay: number | null;
      freeDayAmong: number[];
      startFrom: number | null;
      endBy: number | null;
    } | null;
  }[];
  rooms: { id: string; kind: string; name: string }[];
  parallelSets: { id: string; name: string; teachingIds: string[] }[];
  /** The campuses of the classes (ORD-2), when the register has them. */
  campuses?: { id: string; name: string }[];
  classCampuses?: { classGroupId: string; campusId: string | null }[];
}

/**
 * The work from the register's data, with the register's ids, so the timetable goes back as a
 * draft of the same posts. Support posts follow the students and stay out; posts without hours
 * are left out and counted. What only the tool has (most gaps, travel) starts empty.
 */
export function workbookFromRegister(
  planning: RegisterPlanning,
  title: string,
): { workbook: TimetableWorkbook; withoutHours: number } {
  const base = emptyWorkbook();
  const s = planning.settings;
  const settings: WorkbookSettings = s
    ? { ...s, weights: s.weights ?? null, campusTravelSlots: null }
    : base.settings;
  const campusOf = new Map((planning.classCampuses ?? []).map((c) => [c.classGroupId, c.campusId]));
  const unique = <T extends { id: string }>(rows: T[]) => [
    ...new Map(rows.map((r) => [r.id, r])).values(),
  ];
  let withoutHours = 0;
  const posts: WorkbookPost[] = [];
  for (const p of planning.posts) {
    if (p.kind === 'support') continue;
    if (!p.load) {
      withoutHours += 1;
      continue;
    }
    posts.push({
      id: p.teachingId,
      kind: (WORKBOOK_POST_KINDS as readonly string[]).includes(p.kind)
        ? (p.kind as WorkbookPostKind)
        : 'curricular',
      classId: p.classGroupId,
      subjectId: p.subjectId,
      teacherId: p.teacherId,
      group: p.studyGroupId ? (p.studyGroupName ?? p.studyGroupId) : null,
      weeklyHours: p.load.weeklyHours,
      blockSize: p.load.blockSize,
      maxPerDay: p.load.maxPerDay,
      roomIds: p.load.roomIds,
    });
  }
  const workbook: TimetableWorkbook = {
    ...base,
    title,
    settings,
    campuses: planning.campuses ?? [],
    classes: unique(
      planning.posts.map((p) => ({
        id: p.classGroupId,
        name: p.className,
        campusId: campusOf.get(p.classGroupId) ?? null,
        maxPerDay: null,
      })),
    ),
    subjects: unique(planning.posts.map((p) => ({ id: p.subjectId, name: p.subjectName }))),
    teachers: planning.teachers.map((t) => ({
      id: t.teacherId,
      name: t.name,
      email: null,
      unavailable: t.terms?.unavailable ?? [],
      daysOff: [],
      maxPerDay: t.terms?.maxPerDay ?? null,
      maxGapsPerDay: null,
      freeDayAmong: t.terms?.freeDayAmong ?? [],
      startFrom: t.terms?.startFrom ?? null,
      endBy: t.terms?.endBy ?? null,
    })),
    rooms: planning.rooms.map((r) => ({ id: r.id, name: r.name, kind: r.kind, campusId: null })),
    posts,
    parallelSets: planning.parallelSets.map((p) => ({
      id: p.id,
      name: p.name,
      postIds: p.teachingIds,
    })),
    register: { schoolYearId: planning.schoolYearId },
  };
  return { workbook, withoutHours };
}

/** The timetable as the register takes a draft: each hour by class and posts. */
export function draftHoursOf(
  prepared: PreparedWorkbook,
  placements: readonly Placement[],
): {
  classGroupId: string;
  teachingIds: string[];
  day: number;
  slot: number;
  roomId: string | null;
}[] {
  const classOf = new Map(prepared.input.lessons.map((l) => [l.id, l.classId]));
  return placements.map((p) => ({
    classGroupId: classOf.get(p.lessonId) ?? '',
    teachingIds: [...(prepared.lessonPosts[p.lessonId] ?? [])].sort(),
    day: p.day,
    slot: p.slot,
    roomId: p.roomId,
  }));
}

export type DraftHoursProblem =
  /** An hour names posts that are not one lesson of the register's data today. */
  | { kind: 'unknown_lesson'; teachingIds: string[] }
  /** An hour of a class that is not the class of its lesson. */
  | { kind: 'wrong_class'; classGroupId: string }
  /** Two hours in the same cell of a class. */
  | { kind: 'hour_twice'; classGroupId: string; day: number; slot: number }
  /** A lesson with more or fewer hours than its weekly hours. */
  | { kind: 'hours_mismatch'; lessonId: string; placed: number; hours: number };

/**
 * A timetable sent by a tool (TOOL-1) against the register's data of today: every hour must be a
 * lesson of the data, in its class, once per cell, every lesson with all its hours. The register
 * then checks the rules itself (`evaluateTimetable`): the tool's report is never trusted.
 */
export function placementsFromDraftHours(
  input: SolverInput,
  lessonPosts: Record<string, string[]>,
  hours: readonly {
    classGroupId: string;
    teachingIds: readonly string[];
    day: number;
    slot: number;
  }[],
): { ok: true; placements: Placement[] } | { ok: false; problems: DraftHoursProblem[] } {
  const byPosts = lessonByPosts(lessonPosts);
  const lessons = new Map(input.lessons.map((l) => [l.id, l]));
  const problems: DraftHoursProblem[] = [];
  const placements: Placement[] = [];
  const cells = new Set<string>();
  const count = new Map<string, number>();
  for (const h of hours) {
    const lessonId = byPosts.get(postsKey(h.teachingIds));
    const lesson = lessonId ? lessons.get(lessonId) : undefined;
    if (!lessonId || !lesson) {
      problems.push({ kind: 'unknown_lesson', teachingIds: [...h.teachingIds] });
      continue;
    }
    if (lesson.classId !== h.classGroupId) {
      problems.push({ kind: 'wrong_class', classGroupId: h.classGroupId });
      continue;
    }
    const cell = `${h.classGroupId}|${h.day}|${h.slot}`;
    if (cells.has(cell)) {
      problems.push({ kind: 'hour_twice', classGroupId: h.classGroupId, day: h.day, slot: h.slot });
      continue;
    }
    cells.add(cell);
    count.set(lessonId, (count.get(lessonId) ?? 0) + 1);
    placements.push({ lessonId, day: h.day, slot: h.slot, roomId: null });
  }
  for (const l of input.lessons) {
    const placed = count.get(l.id) ?? 0;
    if (placed !== l.hours)
      problems.push({ kind: 'hours_mismatch', lessonId: l.id, placed, hours: l.hours });
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, placements };
}

/** Why the register refuses a timetable sent by a tool, in Italian. */
export function describeDraftHoursProblem(p: DraftHoursProblem, n: ReportNames): string {
  switch (p.kind) {
    case 'unknown_lesson':
      return 'Un’ora non corrisponde più a una lezione del registro: rileggi i dati e rigenera.';
    case 'wrong_class':
      return `${n.classOf(p.classGroupId)}: un’ora è di una lezione di un’altra classe.`;
    case 'hour_twice':
      return `${n.classOf(p.classGroupId)}: due lezioni ${TIMETABLE_DAY_NAMES[p.day]} alla ${p.slot}ª ora.`;
    case 'hours_mismatch':
      return `${n.lessonOf(p.lessonId)}: ${p.placed} ore nell’orario, ${p.hours} nei dati.`;
  }
}

/** The posts of the work as their sheet (`POSTS_SHEET_COLUMNS`): to fill in elsewhere and import. */
export function postsSheetRows(wb: TimetableWorkbook): string[][] {
  const name = <T extends { id: string; name: string }>(rows: T[], id: string | null) =>
    rows.find((r) => r.id === id)?.name ?? '';
  return wb.posts.map((p) => {
    const cls = wb.classes.find((c) => c.id === p.classId);
    return [
      cls?.name ?? '',
      name(wb.subjects, p.subjectId),
      name(wb.teachers, p.teacherId),
      String(p.weeklyHours),
      p.blockSize === null ? '' : String(p.blockSize),
      p.maxPerDay === null ? '' : String(p.maxPerDay),
      p.roomIds.map((r) => name(wb.rooms, r)).join(', '),
      p.group ?? '',
      p.kind === 'lab_codocent' ? 'sì' : '',
      name(wb.campuses, cls?.campusId ?? null),
    ];
  });
}

/** The teachers of the work as their sheet (`TEACHERS_SHEET_COLUMNS`). */
export function teachersSheetRows(wb: TimetableWorkbook): string[][] {
  const days = (list: readonly number[]) => list.map((d) => TIMETABLE_DAY_SHORT[d]).join(' ');
  const n = (v: number | null) => (v === null ? '' : String(v));
  return wb.teachers.map((t) => [
    t.name,
    t.email ?? '',
    days(t.daysOff),
    n(t.maxPerDay),
    n(t.maxGapsPerDay),
    days(t.freeDayAmong),
    n(t.startFrom),
    n(t.endBy),
  ]);
}
