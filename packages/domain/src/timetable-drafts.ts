/**
 * From the data of a school (ORA-2) to the input of the timetable generator (ORA-1), and the words
 * of its report. A curricular post is one lesson; a co-teaching post (`lab_codocent`) is a lesson
 * with both teachers and the laboratory, taken out of the hours of the curricular post of the same
 * class and subject. Support posts never get here: they follow the students.
 *
 * Lessons at the same time (ORA-6): the posts of a study group with the same subject in several
 * classes (one group of students), and the posts the school puts together in a set (religion and
 * its alternative, two languages of open classes, the subjects of an articulation). In one class
 * they become one lesson with all their teachers; across classes, a parallel set of the solver.
 */

import { hasWishes, solverWeekOf, type TimetableWeekSettings } from './timetable-planning';
import {
  type FixedPlacement,
  type ParallelLessons,
  type Placement,
  type SchoolProfile,
  type SetupProblem,
  type SolverInput,
  type SolverLesson,
  type SolverResult,
  type SolverTeacher,
  type SolverWeights,
  solveTimetable,
  type Violation,
} from './timetable-solver';
import type { WishKind } from './timetable-wishes';

export interface PlanningPost {
  teachingId: string;
  kind: 'curricular' | 'lab_codocent' | 'religion' | 'support';
  classGroupId: string;
  subjectId: string;
  teacherId: string;
  /** The study group of the post (religion, a language, an articulation), if any. */
  studyGroupId?: string | null;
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
  /** The kinds of wish the school takes (ORA-5): the others are left out; all when absent. */
  wishKinds?: readonly WishKind[];
  weights: Partial<SolverWeights> | null;
}

/** Problems of the data found while building the input: the draft is not generated. */
export type PreparationProblem =
  | { kind: 'load_missing'; teachingId: string }
  | { kind: 'codocent_without_curricular'; teachingId: string }
  | { kind: 'codocent_over_curricular'; teachingId: string; hours: number; codocentHours: number }
  | { kind: 'no_lessons' }
  /** A post with co-teaching cannot be in lessons at the same time: its hours are split. */
  | { kind: 'parallel_codocent'; teachingId: string }
  /** Lessons at the same time with different weekly hours. */
  | { kind: 'parallel_hours_mismatch'; teachingIds: string[]; hours: number[] };

/** Teaching posts the school holds at the same hours (ORA-6), from `timetable_parallel_sets`. */
export interface PlanningParallelSet {
  id: string;
  teachingIds: string[];
}

/**
 * The groups of posts at the same time: posts of the same study group and subject, and the posts
 * of each set of the school, joined when they share a post. Each post with others gets the first
 * post of its group as key; posts alone are not in the map.
 */
export function parallelGroupsOf(
  posts: readonly PlanningPost[],
  sets: readonly PlanningParallelSet[],
): Map<string, string> {
  const ids = new Set(posts.filter((p) => p.kind !== 'support').map((p) => p.teachingId));
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    const up = parent.get(x) ?? x;
    if (up === x) return x;
    const root = find(up);
    parent.set(x, root);
    return root;
  };
  const join = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const byGroup = new Map<string, string>();
  for (const p of posts) {
    if (!ids.has(p.teachingId) || p.kind === 'lab_codocent' || !p.studyGroupId) continue;
    const key = `${p.studyGroupId}|${p.subjectId}`;
    const first = byGroup.get(key);
    if (first) join(first, p.teachingId);
    else byGroup.set(key, p.teachingId);
  }
  for (const set of sets) {
    const known = set.teachingIds.filter((id) => ids.has(id));
    for (const id of known.slice(1)) join(known[0] as string, id);
  }
  const size = new Map<string, number>();
  for (const id of ids) size.set(find(id), (size.get(find(id)) ?? 0) + 1);
  const out = new Map<string, string>();
  for (const id of ids) if ((size.get(find(id)) ?? 0) > 1) out.set(id, find(id));
  return out;
}

export type ParallelSetProblem =
  | 'too_few_posts'
  | 'post_not_found'
  | 'support_post'
  | 'codocent_post'
  | 'post_in_other_set';

/**
 * Whether the posts can make a set of the school: two or more posts of the year, curricular or
 * religion (co-teaching follows its curricular post, support follows the students), each in one
 * set only.
 */
export function parallelSetProblem(
  teachingIds: readonly string[],
  found: readonly { teachingId: string; kind: PlanningPost['kind'] }[],
  inOtherSets: readonly string[],
): ParallelSetProblem | null {
  const ids = [...new Set(teachingIds)];
  if (ids.length < 2) return 'too_few_posts';
  const kinds = new Map(found.map((p) => [p.teachingId, p.kind]));
  if (ids.some((id) => !kinds.has(id))) return 'post_not_found';
  if (ids.some((id) => kinds.get(id) === 'support')) return 'support_post';
  if (ids.some((id) => kinds.get(id) === 'lab_codocent')) return 'codocent_post';
  const taken = new Set(inOtherSets);
  if (ids.some((id) => taken.has(id))) return 'post_in_other_set';
  return null;
}

/**
 * Weekly hours of each class: the posts at the same time in a class count once, co-teaching
 * hours are inside those of the curricular post.
 */
export function classHoursOf(
  posts: readonly PlanningPost[],
  sets: readonly PlanningParallelSet[],
): Map<string, number> {
  const groups = parallelGroupsOf(posts, sets);
  const byKey = new Map<string, { classId: string; hours: number }>();
  for (const p of posts) {
    if (p.kind === 'support' || p.kind === 'lab_codocent') continue;
    const key = `${p.classGroupId}|${groups.get(p.teachingId) ?? p.teachingId}`;
    const hours = Math.max(byKey.get(key)?.hours ?? 0, p.load?.weeklyHours ?? 0);
    byKey.set(key, { classId: p.classGroupId, hours });
  }
  const out = new Map<string, number>();
  for (const { classId, hours } of byKey.values())
    out.set(classId, (out.get(classId) ?? 0) + hours);
  return out;
}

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
  parallelSets: readonly PlanningParallelSet[] = [],
): PreparedInput {
  const problems: PreparationProblem[] = [];
  const placed = posts.filter((p) => p.kind !== 'support');
  for (const p of placed)
    if (!p.load) problems.push({ kind: 'load_missing', teachingId: p.teachingId });

  // Two groups of one class may share a subject (two languages): the group is part of the key.
  const key = (p: PlanningPost) => `${p.classGroupId}|${p.subjectId}|${p.studyGroupId ?? ''}`;
  const mains = new Map<string, PlanningPost>();
  // A co-teaching post saved without the group of its curricular post (or the reverse) still
  // finds it when that class has only one curricular post of the subject.
  const classSubject = (p: PlanningPost) => `${p.classGroupId}|${p.subjectId}`;
  const mainsBySubject = new Map<string, PlanningPost[]>();
  for (const p of placed) {
    if (p.kind === 'lab_codocent' || !p.load) continue;
    mains.set(key(p), p);
    mainsBySubject.set(classSubject(p), [...(mainsBySubject.get(classSubject(p)) ?? []), p]);
  }
  const mainOf = (co: PlanningPost): PlanningPost | undefined => {
    const exact = mains.get(key(co));
    if (exact) return exact;
    const same = mainsBySubject.get(classSubject(co)) ?? [];
    return same.length === 1 ? same[0] : undefined;
  };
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
    const main = mainOf(co);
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
  const parallel = joinParallel(
    lessons,
    lessonPosts,
    parallelGroupsOf(placed, parallelSets),
    problems,
  );
  if (lessons.length === 0) problems.push({ kind: 'no_lessons' });

  const teacherIds = new Set(lessons.flatMap((l) => l.teacherIds));
  const termsOf = new Map(terms.map((t) => [t.teacherId, t]));
  const teachers: SolverTeacher[] = [...teacherIds].map((id) => {
    const t = termsOf.get(id);
    if (!t) return { id };
    const takes = (k: WishKind) => !settings.wishKinds || settings.wishKinds.includes(k);
    const taken = {
      freeDayAmong: takes('free_day') ? t.freeDayAmong : [],
      startFrom: takes('start_from') ? t.startFrom : null,
      endBy: takes('end_by') ? t.endBy : null,
    };
    const wishes = {
      ...(taken.freeDayAmong.length > 0 ? { freeDayAmong: taken.freeDayAmong } : {}),
      ...(taken.startFrom !== null ? { startFrom: taken.startFrom } : {}),
      ...(taken.endBy !== null ? { endBy: taken.endBy } : {}),
    };
    return {
      id,
      ...(t.unavailable.length > 0 ? { unavailable: t.unavailable } : {}),
      ...(t.maxPerDay !== null ? { maxPerDay: t.maxPerDay } : {}),
      ...(hasWishes(taken) ? { wishes } : {}),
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
      ...(parallel.length > 0 ? { parallel } : {}),
    },
    lessonPosts,
    problems,
  };
}

/**
 * The lessons of each group of posts at the same time: in one class merged into one lesson with
 * every teacher and post, across classes a parallel set. Groups with a co-teaching post or with
 * different weekly hours are left as they are, with the problem.
 */
function joinParallel(
  lessons: SolverLesson[],
  lessonPosts: Record<string, string[]>,
  groups: Map<string, string>,
  problems: PreparationProblem[],
): ParallelLessons[] {
  const byGroup = new Map<string, SolverLesson[]>();
  for (const l of lessons) {
    const main = lessonPosts[l.id]?.[0];
    const group = main ? groups.get(main) : undefined;
    if (group) byGroup.set(group, [...(byGroup.get(group) ?? []), l]);
  }
  const removed = new Set<string>();
  const parallel: ParallelLessons[] = [];
  for (const members of byGroup.values()) {
    if (members.length < 2) continue;
    const mains = members.map((l) => lessonPosts[l.id]?.[0] as string);
    const split = mains.find((m, i) => mains.indexOf(m) !== i);
    if (split) {
      problems.push({ kind: 'parallel_codocent', teachingId: split });
      continue;
    }
    if (new Set(members.map((l) => l.hours)).size > 1) {
      problems.push({
        kind: 'parallel_hours_mismatch',
        teachingIds: members.flatMap((l) => lessonPosts[l.id] ?? []),
        hours: members.map((l) => l.hours),
      });
      continue;
    }
    // One lesson per class: the posts of a class at the same time share its hours.
    const byClass = new Map<string, SolverLesson>();
    for (const l of members) {
      const first = byClass.get(l.classId);
      if (!first) {
        byClass.set(l.classId, l);
        continue;
      }
      first.teacherIds = [...new Set([...first.teacherIds, ...l.teacherIds])];
      const rooms = [...new Set([...(first.roomIds ?? []), ...(l.roomIds ?? [])])];
      if (rooms.length > 0) first.roomIds = rooms;
      lessonPosts[first.id] = [...(lessonPosts[first.id] ?? []), ...(lessonPosts[l.id] ?? [])];
      delete lessonPosts[l.id];
      removed.add(l.id);
    }
    if (byClass.size > 1)
      parallel.push({
        id: `P${parallel.length + 1}`,
        lessonIds: [...byClass.values()].map((l) => l.id),
      });
  }
  if (removed.size > 0) {
    const kept = lessons.filter((l) => !removed.has(l.id));
    lessons.splice(0, lessons.length, ...kept);
  }
  return parallel;
}

const DAY_NAMES = ['', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

/** Names for the report: classes, teachers, rooms, teaching posts. */
export interface ReportNames {
  classOf(id: string): string;
  teacherOf(id: string): string;
  roomOf(id: string): string;
  postOf(teachingId: string): string;
  lessonOf(lessonId: string): string;
  /** The lessons of a parallel set, for the report; «Lezioni contemporanee» when absent. */
  parallelOf?(setId: string): string;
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
    case 'parallel_codocent':
      return `${n.postOf(p.teachingId)}: ha una compresenza, non può stare fra le lezioni contemporanee.`;
    case 'parallel_hours_mismatch':
      return `Lezioni contemporanee con ore settimanali diverse (${p.hours.join(', ')}): ${p.teachingIds.map((id) => n.postOf(id)).join('; ')}.`;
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
    case 'room_other_campus':
      return `${n.lessonOf(p.lessonId)}: ${n.roomOf(p.roomId)} è in un altro plesso della classe.`;
    case 'teacher_overloaded':
      return `${n.teacherOf(p.teacherId)}: ${p.hours} ore, ma ne può fare al massimo ${p.capacity} con le ore in cui non c’è e il massimo al giorno.`;
    case 'rooms_insufficient':
      return `${p.roomIds.map((r) => n.roomOf(r)).join(', ')}: servono ${p.hours} ore, le aule ne hanno ${p.capacity} a settimana.`;
    case 'fixed_unknown_lesson':
      return 'Un’ora bloccata non corrisponde più a una lezione: sbloccala.';
    case 'fixed_outside_day':
      return `${n.lessonOf(p.lessonId)}: l’ora bloccata ${DAY_NAMES[p.day]} alla ${p.slot}ª ora è fuori dalla giornata della classe.`;
    case 'fixed_twice':
      return `${n.lessonOf(p.lessonId)}: due ore bloccate ${DAY_NAMES[p.day]} alla ${p.slot}ª ora nella stessa classe.`;
    case 'fixed_over_hours':
      return `${n.lessonOf(p.lessonId)}: ${p.fixed} ore bloccate, ma la lezione ne ha ${p.hours} a settimana.`;
    case 'parallel_unknown_lesson':
    case 'parallel_twice':
      return 'Lezioni contemporanee: dati incompleti, rigenera la bozza.';
    case 'parallel_same_class':
      return `${n.classOf(p.classId)}: due lezioni contemporanee nella stessa classe.`;
    case 'parallel_hours_mismatch':
      return `Lezioni contemporanee con ore settimanali diverse: ${p.lessonIds.map((l) => n.lessonOf(l)).join('; ')}.`;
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
    case 'parallel_apart':
      return `${n.parallelOf?.(v.setId) ?? 'Lezioni contemporanee'}: ${DAY_NAMES[v.day]} alla ${v.slot}ª ora non sono insieme in tutte le classi.`;
    case 'teacher_gaps_over':
      return `${n.teacherOf(v.teacherId)}: ${v.gaps} ore buche ${DAY_NAMES[v.day]}, oltre il suo massimo.`;
    case 'campus_travel':
      return `${n.teacherOf(v.teacherId)}: ${DAY_NAMES[v.day]} alla ${v.slot}ª ora cambia plesso senza il tempo per spostarsi.`;
  }
}

/** A draft waits for the worker, is generated, and ends done or failed. */
export const TIMETABLE_DRAFT_STATUSES = ['queued', 'running', 'done', 'failed'] as const;
export type TimetableDraftStatus = (typeof TIMETABLE_DRAFT_STATUSES)[number];

/** An hour of a class in a draft: the cell, whatever lesson is in it. */
export interface DraftHour {
  classId: string;
  day: number;
  slot: number;
}

const sameHour = (a: DraftHour, b: DraftHour) =>
  a.classId === b.classId && a.day === b.day && a.slot === b.slot;

/**
 * The report of a timetable as it is, without moving anything: the same rules and costs as the
 * generator, the rooms matched again hour by hour.
 */
export function evaluateTimetable(
  input: SolverInput,
  placements: readonly Placement[],
): SolverResult {
  return solveTimetable({
    ...input,
    fixed: placements.map((p) => ({ lessonId: p.lessonId, day: p.day, slot: p.slot })),
    iterations: 0,
  });
}

export type SwapOutcome =
  | { ok: true; result: SolverResult }
  | {
      ok: false;
      /** `parallel_hour_missing`: another class of a parallel set has no lesson at that hour. */
      problem: 'hour_not_found' | 'same_lesson' | 'hour_locked' | 'parallel_hour_missing';
    }
  | { ok: false; problem: 'setup'; setup: SetupProblem[] }
  /** Hard rules the swap would break, that the draft did not break already. */
  | { ok: false; problem: 'breaks_rules'; broken: Violation[] };

/** A rule broken in an hour, whatever lessons share a shortage of rooms. */
const violationKey = (v: Violation) =>
  v.kind === 'room_shortage' ? `${v.kind}|${v.day}|${v.slot}` : JSON.stringify(v);

/**
 * A change by hand in a draft (ORA-4): two hours of the same class exchange their lessons. Refused
 * when an hour is locked, or when the swap breaks a hard rule the draft did not break already, so
 * a valid draft stays valid; the preferences may get worse, the costs say by how much. When an
 * hour holds lessons at the same time in other classes (ORA-6), the same two hours swap in each of
 * those classes too, so the set stays together.
 */
export function swapHours(
  input: SolverInput,
  placements: readonly Placement[],
  locked: readonly DraftHour[],
  a: DraftHour,
  b: { day: number; slot: number },
): SwapOutcome {
  const target = { classId: a.classId, day: b.day, slot: b.slot };
  const classOf = new Map(input.lessons.map((l) => [l.id, l.classId]));
  const setOf = new Map<string, string[]>();
  for (const set of input.parallel ?? [])
    for (const id of set.lessonIds) setOf.set(id, set.lessonIds);
  const at = (h: DraftHour) =>
    placements.findIndex(
      (p) => classOf.get(p.lessonId) === h.classId && p.day === h.day && p.slot === h.slot,
    );
  const ia = at(a);
  const ib = at(target);
  if (ia < 0 || ib < 0) return { ok: false, problem: 'hour_not_found' };
  if ((placements[ia] as Placement).lessonId === (placements[ib] as Placement).lessonId)
    return { ok: false, problem: 'same_lesson' };
  // The classes that move: this one, and those of the parallel sets met in the two hours.
  const classes = [a.classId];
  const swaps = new Map<number, number>();
  for (let k = 0; k < classes.length; k++) {
    const classId = classes[k] as string;
    const from = { classId, day: a.day, slot: a.slot };
    const to = { classId, day: b.day, slot: b.slot };
    const x = at(from);
    const y = at(to);
    if (x < 0 || y < 0) return { ok: false, problem: 'parallel_hour_missing' };
    if (locked.some((h) => sameHour(h, from) || sameHour(h, to)))
      return { ok: false, problem: 'hour_locked' };
    swaps.set(x, y);
    swaps.set(y, x);
    for (const i of [x, y])
      for (const id of setOf.get((placements[i] as Placement).lessonId) ?? []) {
        const other = classOf.get(id);
        if (other && !classes.includes(other)) classes.push(other);
      }
  }
  const next = placements.map((p, i) => {
    const j = swaps.get(i);
    return j === undefined ? p : { ...p, lessonId: (placements[j] as Placement).lessonId };
  });
  const before = new Set(evaluateTimetable(input, placements).violations.map(violationKey));
  const after = evaluateTimetable(input, next);
  if (after.setup.length > 0) return { ok: false, problem: 'setup', setup: after.setup };
  const broken = after.violations.filter((v) => !before.has(violationKey(v)));
  if (broken.length > 0) return { ok: false, problem: 'breaks_rules', broken };
  return { ok: true, result: after };
}

/** A draft to start again from: its input, its lessons' posts, its hours and the locked ones. */
export interface LockedDraft {
  input: SolverInput;
  lessonPosts: Record<string, string[]>;
  placements: readonly Placement[];
  locked: readonly DraftHour[];
}

/**
 * The locked hours of a draft as fixed hours of a new input built from today's data: a lesson is
 * the same when it has the same teaching posts. Locked hours whose lesson is gone (a post removed,
 * a co-teaching added) are returned apart, to be unlocked by the person.
 */
export function carryLocks(
  from: LockedDraft,
  lessonPosts: Record<string, string[]>,
): { fixed: FixedPlacement[]; lost: DraftHour[] } {
  const keyOf = (posts: readonly string[]) => [...posts].sort().join('|');
  const nextByKey = new Map(Object.entries(lessonPosts).map(([id, posts]) => [keyOf(posts), id]));
  const classOf = new Map(from.input.lessons.map((l) => [l.id, l.classId]));
  const fixed: FixedPlacement[] = [];
  const lost: DraftHour[] = [];
  for (const h of from.locked) {
    const p = from.placements.find(
      (x) => classOf.get(x.lessonId) === h.classId && x.day === h.day && x.slot === h.slot,
    );
    const next = p ? nextByKey.get(keyOf(from.lessonPosts[p.lessonId] ?? [])) : undefined;
    if (next) fixed.push({ lessonId: next, day: h.day, slot: h.slot });
    else lost.push(h);
  }
  return { fixed, lost };
}

/** A locked hour that cannot be carried, in Italian. */
export function describeLostLock(h: DraftHour, n: ReportNames): string {
  return `${n.classOf(h.classId)}, ${DAY_NAMES[h.day]} alla ${h.slot}ª ora: la lezione bloccata non c’è più nei dati, sbloccala.`;
}

/** Why a swap was refused, in Italian, with the rules as in the report. */
export function describeSwapRefusal(
  outcome: Exclude<SwapOutcome, { ok: true }>,
  n: ReportNames,
): string {
  switch (outcome.problem) {
    case 'hour_not_found':
      return 'Quell’ora non c’è nella giornata della classe.';
    case 'same_lesson':
      return 'Le due ore hanno la stessa lezione: non cambia nulla.';
    case 'hour_locked':
      return 'Un’ora è bloccata: sbloccala prima di spostarla.';
    case 'parallel_hour_missing':
      return 'Le lezioni contemporanee si spostano in tutte le classi insieme, ma in una di esse quell’ora non c’è.';
    case 'setup':
      return outcome.setup.map((p) => describeSetup(p, n)).join(' ');
    case 'breaks_rules':
      return `Lo scambio rompe una regola rigida: ${outcome.broken.map((v) => describeViolation(v, n)).join(' ')}`;
  }
}
