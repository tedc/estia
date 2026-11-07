/**
 * From the data of a school (ORA-2) to the input of the timetable generator (ORA-1), and the words
 * of its report. A curricular post is one lesson; a co-teaching post (`lab_codocent`) is a lesson
 * with both teachers and the laboratory, taken out of the hours of the curricular post of the same
 * class and subject. Support posts never get here: they follow the students.
 */

import { hasWishes, solverWeekOf, type TimetableWeekSettings } from './timetable-planning';
import type {
  SchoolProfile,
  SetupProblem,
  SolverInput,
  SolverLesson,
  SolverTeacher,
  SolverWeights,
  Violation,
} from './timetable-solver';

export interface PlanningPost {
  teachingId: string;
  kind: 'curricular' | 'lab_codocent' | 'religion' | 'support';
  classGroupId: string;
  subjectId: string;
  teacherId: string;
  load: {
    weeklyHours: number;
    blockSize: number | null;
    maxPerDay: number | null;
    roomIds: string[];
  } | null;
}

export interface PlanningTerms {
  teacherId: string;
  unavailable: { day: number; slot: number }[];
  maxPerDay: number | null;
  freeDayAmong: number[];
  startFrom: number | null;
  endBy: number | null;
}

export interface PlanningSettings extends TimetableWeekSettings {
  profile: SchoolProfile;
  acceptsWishes: boolean;
  weights: Partial<SolverWeights> | null;
}

/** Problems of the data found while building the input: the draft is not generated. */
export type PreparationProblem =
  | { kind: 'load_missing'; teachingId: string }
  | { kind: 'codocent_without_curricular'; teachingId: string }
  | { kind: 'codocent_over_curricular'; teachingId: string; hours: number; codocentHours: number }
  | { kind: 'no_lessons' };

export interface PreparedInput {
  input: SolverInput;
  /** The teaching posts behind each lesson of the input: one, or two for co-teaching. */
  lessonPosts: Record<string, string[]>;
  problems: PreparationProblem[];
}

export function prepareSolverInput(
  settings: PlanningSettings,
  posts: PlanningPost[],
  terms: PlanningTerms[],
  options: { seed: number; iterations: number },
): PreparedInput {
  const problems: PreparationProblem[] = [];
  const placed = posts.filter((p) => p.kind !== 'support');
  for (const p of placed)
    if (!p.load) problems.push({ kind: 'load_missing', teachingId: p.teachingId });

  const key = (p: PlanningPost) => `${p.classGroupId}|${p.subjectId}`;
  const mains = new Map<string, PlanningPost>();
  for (const p of placed) if (p.kind !== 'lab_codocent' && p.load) mains.set(key(p), p);
  const taken = new Map<string, number>();
  const lessons: SolverLesson[] = [];
  const lessonPosts: Record<string, string[]> = {};
  const roomIds = new Set<string>();

  const lessonOf = (
    id: string,
    main: PlanningPost,
    teacherIds: string[],
    hours: number,
    load: NonNullable<PlanningPost['load']>,
  ): SolverLesson => {
    for (const r of load.roomIds) roomIds.add(r);
    return {
      id,
      classId: main.classGroupId,
      subjectId: main.subjectId,
      teacherIds,
      hours,
      ...(load.blockSize ? { block: load.blockSize } : {}),
      ...(load.maxPerDay ? { maxPerDay: load.maxPerDay } : {}),
      ...(load.roomIds.length > 0 ? { roomIds: load.roomIds } : {}),
    };
  };

  for (const co of placed) {
    if (co.kind !== 'lab_codocent' || !co.load) continue;
    const main = mains.get(key(co));
    if (!main?.load) {
      problems.push({ kind: 'codocent_without_curricular', teachingId: co.teachingId });
      continue;
    }
    const used = (taken.get(main.teachingId) ?? 0) + co.load.weeklyHours;
    if (used > main.load.weeklyHours) {
      problems.push({
        kind: 'codocent_over_curricular',
        teachingId: co.teachingId,
        hours: main.load.weeklyHours,
        codocentHours: used,
      });
      continue;
    }
    taken.set(main.teachingId, used);
    // The laboratory of the co-teaching, or the rooms of the curricular post if it names none.
    const load = co.load.roomIds.length > 0 ? co.load : { ...co.load, roomIds: main.load.roomIds };
    const id = `L${lessons.length + 1}`;
    lessons.push(lessonOf(id, main, [main.teacherId, co.teacherId], co.load.weeklyHours, load));
    lessonPosts[id] = [main.teachingId, co.teachingId];
  }
  for (const main of mains.values()) {
    if (!main.load) continue;
    const hours = main.load.weeklyHours - (taken.get(main.teachingId) ?? 0);
    if (hours <= 0) continue;
    // Hours alone in the classroom: the rooms belong to the co-teaching, if there is one.
    const load = taken.has(main.teachingId) ? { ...main.load, roomIds: [] } : main.load;
    const id = `L${lessons.length + 1}`;
    lessons.push(lessonOf(id, main, [main.teacherId], hours, load));
    lessonPosts[id] = [main.teachingId];
  }
  if (lessons.length === 0) problems.push({ kind: 'no_lessons' });

  const teacherIds = new Set(lessons.flatMap((l) => l.teacherIds));
  const termsOf = new Map(terms.map((t) => [t.teacherId, t]));
  const teachers: SolverTeacher[] = [...teacherIds].map((id) => {
    const t = termsOf.get(id);
    if (!t) return { id };
    const wishes = {
      ...(t.freeDayAmong.length > 0 ? { freeDayAmong: t.freeDayAmong } : {}),
      ...(t.startFrom !== null ? { startFrom: t.startFrom } : {}),
      ...(t.endBy !== null ? { endBy: t.endBy } : {}),
    };
    return {
      id,
      ...(t.unavailable.length > 0 ? { unavailable: t.unavailable } : {}),
      ...(t.maxPerDay !== null ? { maxPerDay: t.maxPerDay } : {}),
      ...(hasWishes(t) ? { wishes } : {}),
    };
  });

  return {
    input: {
      week: solverWeekOf(settings),
      profile: settings.profile,
      classes: [...new Set(lessons.map((l) => l.classId))].map((id) => ({ id })),
      lessons,
      teachers,
      rooms: [...roomIds].map((id) => ({ id, kind: 'lab' })),
      respectWishes: settings.acceptsWishes,
      seed: options.seed,
      iterations: options.iterations,
      ...(settings.weights ? { weights: settings.weights } : {}),
    },
    lessonPosts,
    problems,
  };
}

const DAY_NAMES = ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** Names for the report: classes, teachers, rooms, teaching posts. */
export interface ReportNames {
  classOf(id: string): string;
  teacherOf(id: string): string;
  roomOf(id: string): string;
  postOf(teachingId: string): string;
  lessonOf(lessonId: string): string;
}

/** A problem of the data, in Italian, for the person preparing the timetable. */
export function describePreparation(p: PreparationProblem, n: ReportNames): string {
  switch (p.kind) {
    case 'load_missing':
      return `${n.postOf(p.teachingId)}: mancano le ore settimanali.`;
    case 'codocent_without_curricular':
      return `${n.postOf(p.teachingId)}: compresenza senza la cattedra curricolare della stessa materia nella classe.`;
    case 'codocent_over_curricular':
      return `${n.postOf(p.teachingId)}: ${p.codocentHours} ore di compresenza su ${p.hours} della cattedra curricolare.`;
    case 'no_lessons':
      return 'Nessuna cattedra ha ancora le ore settimanali.';
  }
}

export function describeSetup(p: SetupProblem, n: ReportNames): string {
  switch (p.kind) {
    case 'class_hours_mismatch':
      return `${n.classOf(p.classId)}: ${p.lessonHours} ore di lezione, la settimana ne tiene ${p.capacity}.`;
    case 'unknown_class':
    case 'unknown_teacher':
    case 'unknown_room':
      return `${n.lessonOf(p.lessonId)}: dati incompleti.`;
    case 'teacher_overloaded':
      return `${n.teacherOf(p.teacherId)}: ${p.hours} ore, ma ne può fare al massimo ${p.capacity} con le ore in cui non c’è e il massimo al giorno.`;
    case 'rooms_insufficient':
      return `${p.roomIds.map((r) => n.roomOf(r)).join(', ')}: servono ${p.hours} ore, le aule ne hanno ${p.capacity} a settimana.`;
  }
}

export function describeViolation(v: Violation, n: ReportNames): string {
  switch (v.kind) {
    case 'teacher_clash':
      return `${n.teacherOf(v.teacherId)} in due classi ${DAY_NAMES[v.day]} alla ${v.slot}ª ora.`;
    case 'teacher_unavailable':
      return `${n.teacherOf(v.teacherId)} messo ${DAY_NAMES[v.day]} alla ${v.slot}ª ora, quando non c’è.`;
    case 'teacher_day_overload':
      return `${n.teacherOf(v.teacherId)}: ${v.hours} ore ${DAY_NAMES[v.day]}, oltre il suo massimo.`;
    case 'room_shortage':
      return `Aule insufficienti ${DAY_NAMES[v.day]} alla ${v.slot}ª ora per ${v.lessonIds.map((l) => n.lessonOf(l)).join(', ')}.`;
    case 'subject_day_overload':
      return `${n.lessonOf(v.lessonId)}: ${v.hours} ore ${DAY_NAMES[v.day]}, oltre il massimo della materia.`;
  }
}

/** A draft waits for the worker, is generated, and ends done or failed. */
export const TIMETABLE_DRAFT_STATUSES = ['queued', 'running', 'done', 'failed'] as const;
export type TimetableDraftStatus = (typeof TIMETABLE_DRAFT_STATUSES)[number];
