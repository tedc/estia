/**
 * The timetable generator (ORA-1): from the teaching posts with their weekly hours, the rooms, the
 * school week and, if the school accepts them, the teachers' wishes (desiderata), a weekly timetable.
 *
 * How it works:
 * 1. Each class gets a skeleton: its weekly hours spread over the school days, longer days on the
 *    days with afternoons; a day is always contiguous from the first hour (no holes for students).
 * 2. The hours of the lessons fill the skeleton of their class, labs first.
 * 3. A local search (simulated annealing) swaps two hours of the same class, so the hours of each
 *    class never change, and keeps a swap when the cost falls (or, early on, sometimes when it
 *    rises). The cost weighs hard rules (never broken in a valid timetable) and preferences, with
 *    weights from the kind of school.
 *
 * Lessons at the same time in several classes (ORA-6: religion and its alternative, languages in
 * open classes, the subjects of articulated classes) are a parallel set: their hours are placed
 * together in the common hours of the classes, and a move touching one of them exchanges the same
 * two hours in every class of the set, so the set moves as a whole. Hours of a set apart are a
 * hard rule. A teacher in more lessons of a set (one teacher for students of two classes) counts
 * once in each hour.
 *
 * Teachers across campuses (TOOL-1): a class may belong to a campus (plesso), and a teacher who
 * changes campus on a day needs the free hours the school says to travel between them
 * (`campusTravelSlots`). A teacher may have a most of gaps (ore buche) a day. Both are hard rules.
 *
 * Pure and deterministic: the same input and seed give the same timetable. A time budget
 * (`timeBudgetMs`) may stop the search early: then the result depends on the speed of the
 * machine too, and `search.stoppedBy` says so.
 */

/** The kind of school decides what matters most after the hard rules. */
export const SCHOOL_PROFILES = ['liceo', 'tecnico', 'professionale', 'artistico'] as const;
export type SchoolProfile = (typeof SCHOOL_PROFILES)[number];

export interface SolverWeek {
  /** ISO weekdays of school: [1..5] for the short week, [1..6] with Saturday. */
  days: number[];
  /** Morning hours of each day, e.g. 6. */
  morningSlots: number;
  /** Afternoon hours after the lunch break, on some days only: none for a morning-only school. */
  afternoon?: { days: number[]; slots: number };
}

export interface SolverClass {
  id: string;
  /** At most this many hours a day (default: every slot of the day). */
  maxPerDay?: number;
  /** The campus (plesso) the class is in, for teachers moving between campuses (TOOL-1). */
  campusId?: string;
}

export interface SolverRoom {
  id: string;
  /** E.g. «lab», «gym». */
  kind: string;
  /** The campus the room is in: only classes of that campus may use it. None = any campus. */
  campusId?: string;
}

export interface SolverLesson {
  id: string;
  classId: string;
  subjectId: string;
  /** One teacher, or more together (co-teaching with the technical-practical teacher, ITP). */
  teacherIds: string[];
  /** Weekly hours. */
  hours: number;
  /** Preferred consecutive block (2 or 3 for a lab); 1 = single hours spread over the week. */
  block?: number;
  /** At most this many hours a day (default: the block, or 2). */
  maxPerDay?: number;
  /** The rooms it may use (one per hour); none = the classroom. */
  roomIds?: string[];
}

export interface TeacherWishes {
  /** Wants at least one of these days free (giorno libero). */
  freeDayAmong?: number[];
  /** Enters from this hour (2 = ingresso alla seconda ora). */
  startFrom?: number;
  /** Leaves by this hour. */
  endBy?: number;
}

export interface SolverTeacher {
  id: string;
  /** Hours the teacher cannot be at this school (another school, part time): hard. */
  unavailable?: { day: number; slot: number }[];
  /** At most this many hours a day: hard. */
  maxPerDay?: number;
  /** At most this many gaps (ore buche) in a day: hard (TOOL-1). None = only the preference. */
  maxGapsPerDay?: number;
  wishes?: TeacherWishes;
}

export interface SolverInput {
  week: SolverWeek;
  profile: SchoolProfile;
  classes: SolverClass[];
  lessons: SolverLesson[];
  teachers: SolverTeacher[];
  rooms?: SolverRoom[];
  /** Whether the school takes the desiderata into account. */
  respectWishes: boolean;
  seed?: number;
  /** Moves of the local search (default 200 000). */
  iterations?: number;
  /** The school's own weights, over the defaults of its profile. */
  weights?: Partial<SolverWeights>;
  /**
   * Hours placed beforehand that the search never moves (ORA-4): the hours locked in a draft, or
   * every hour of a draft changed by hand, to check it again with no moves.
   */
  fixed?: FixedPlacement[];
  /**
   * Lessons of different classes always at the same hours (ORA-6): one set per group of students
   * taught at the same time. Every lesson of a set has the same weekly hours.
   */
  parallel?: ParallelLessons[];
  /**
   * Free hours a teacher needs between two lessons in different campuses on the same day (TOOL-1):
   * 0 = only never in two campuses in the same hour, 1 = one free hour to travel. None = no rule.
   */
  campusTravelSlots?: number;
  /**
   * Milliseconds the search may last at most: it stops there with the best it has (TOOL-1, the
   * generator in the browser). None = only the iterations.
   */
  timeBudgetMs?: number;
  /** The clock for the time budget (milliseconds); `Date.now` when absent. For tests. */
  clock?: () => number;
  /** Called now and then during the search, for a progress bar: moves done, of how many. */
  onProgress?: (done: number, total: number) => void;
}

/** Lessons of different classes held at the same hours, moved together. */
export interface ParallelLessons {
  id: string;
  lessonIds: string[];
}

/** An hour of a lesson put in a cell of its class beforehand. */
export interface FixedPlacement {
  lessonId: string;
  day: number;
  slot: number;
}

export interface SolverWeights {
  /** Each gap (ora buca) in a teacher's day. */
  gap: number;
  /** A block (lab) split or not whole. */
  block: number;
  /** A single-hour subject twice the same day. */
  repeat: number;
  /** A wish of a teacher not met. */
  wish: number;
  /** Uneven days of a class. */
  uneven: number;
}

export interface Placement {
  lessonId: string;
  day: number;
  slot: number;
  roomId: string | null;
}

export type Violation =
  | { kind: 'teacher_clash'; teacherId: string; day: number; slot: number }
  | { kind: 'teacher_unavailable'; teacherId: string; day: number; slot: number }
  | { kind: 'teacher_day_overload'; teacherId: string; day: number; hours: number }
  | { kind: 'room_shortage'; day: number; slot: number; lessonIds: string[] }
  | { kind: 'subject_day_overload'; lessonId: string; day: number; hours: number }
  /** An hour of a parallel set that not every class of the set has at that time. */
  | { kind: 'parallel_apart'; setId: string; day: number; slot: number }
  /** More gaps in a teacher's day than the most they accept (TOOL-1). */
  | { kind: 'teacher_gaps_over'; teacherId: string; day: number; gaps: number }
  /** A teacher changes campus without the free hours to travel (TOOL-1). */
  | { kind: 'campus_travel'; teacherId: string; day: number; slot: number };

export type SetupProblem =
  | { kind: 'class_hours_mismatch'; classId: string; lessonHours: number; capacity: number }
  | { kind: 'unknown_class'; lessonId: string }
  | { kind: 'unknown_teacher'; lessonId: string; teacherId: string }
  | { kind: 'unknown_room'; lessonId: string; roomId: string }
  /** A lesson may use a room of another campus than its class's (TOOL-1). */
  | { kind: 'room_other_campus'; lessonId: string; roomId: string }
  /** A teacher has more hours than the week can hold, minus the hours they are away. */
  | { kind: 'teacher_overloaded'; teacherId: string; hours: number; capacity: number }
  /** The lessons needing these rooms have more hours than the rooms have in a week. */
  | { kind: 'rooms_insufficient'; roomIds: string[]; hours: number; capacity: number }
  /** A fixed hour of a lesson that is not in the input. */
  | { kind: 'fixed_unknown_lesson'; lessonId: string }
  /** A fixed hour outside the days and hours of its class. */
  | { kind: 'fixed_outside_day'; lessonId: string; day: number; slot: number }
  /** Two fixed hours in the same cell of a class. */
  | { kind: 'fixed_twice'; lessonId: string; day: number; slot: number }
  /** More fixed hours than the weekly hours of the lesson. */
  | { kind: 'fixed_over_hours'; lessonId: string; fixed: number; hours: number }
  /** A lesson of a parallel set that is not in the input. */
  | { kind: 'parallel_unknown_lesson'; setId: string; lessonId: string }
  /** A lesson in two parallel sets. */
  | { kind: 'parallel_twice'; lessonId: string }
  /** Two lessons of the same class in a parallel set: one class has one lesson an hour. */
  | { kind: 'parallel_same_class'; setId: string; classId: string }
  /** Lessons of a parallel set with different weekly hours. */
  | { kind: 'parallel_hours_mismatch'; setId: string; lessonIds: string[] };

export interface SolverResult {
  ok: boolean;
  /** Problems in the data: nothing is generated until they are fixed. */
  setup: SetupProblem[];
  placements: Placement[];
  /** Hard rules still broken: an empty list is a valid timetable. */
  violations: Violation[];
  /** What the preferences cost, by kind, for the report. */
  costs: {
    teacherGaps: number;
    blocksBroken: number;
    sameDayRepeats: number;
    wishesUnmet: number;
    unevenDays: number;
  };
  /** Days per class, e.g. { cls_a: { 1: 6, 2: 6, 3: 7 } }. */
  dayLengths: Record<string, Record<number, number>>;
  /**
   * How the search ended (TOOL-1): every move tried, a timetable with no cost found earlier, or
   * the time budget over. Absent in drafts generated before.
   */
  search?: { moves: number; stoppedBy: 'moves' | 'solved' | 'time' };
}

/** Weights: hard rules dwarf every preference. */
const HARD = 10_000;
export const PROFILE_WEIGHTS: Record<SchoolProfile, SolverWeights> = {
  // Licei: subjects spread over the week, few gaps; labs matter less.
  liceo: { gap: 6, block: 8, repeat: 12, wish: 20, uneven: 3 },
  // Technical and vocational schools, art schools: labs in whole blocks first.
  tecnico: { gap: 6, block: 30, repeat: 8, wish: 20, uneven: 3 },
  professionale: { gap: 6, block: 40, repeat: 6, wish: 20, uneven: 3 },
  artistico: { gap: 6, block: 35, repeat: 6, wish: 20, uneven: 3 },
};

/** A small fast seeded generator (mulberry32). */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The slots of a day: the morning, then the afternoon on its days. */
export function slotsOfDay(week: SolverWeek, day: number): number {
  return week.morningSlots + (week.afternoon?.days.includes(day) ? week.afternoon.slots : 0);
}

/**
 * Spreads the weekly hours of a class over the days as evenly as possible, the longer days on
 * the days with more slots; `null` when they do not fit.
 */
export function dayLengths(
  week: SolverWeek,
  weeklyHours: number,
  maxPerDay?: number,
): Record<number, number> | null {
  const caps = week.days.map((d) => ({ d, cap: Math.min(slotsOfDay(week, d), maxPerDay ?? 99) }));
  const total = caps.reduce((s, c) => s + c.cap, 0);
  if (weeklyHours > total) return null;
  const lengths: Record<number, number> = {};
  for (const c of caps) lengths[c.d] = 0;
  // One hour at a time to the day with the most room left, ties to the earlier day.
  for (let h = 0; h < weeklyHours; h++) {
    let best: { d: number; cap: number } | null = null;
    for (const c of caps) {
      const len = lengths[c.d] ?? 0;
      if (len >= c.cap) continue;
      if (!best || len < (lengths[best.d] ?? 0)) best = c;
      // Days with afternoons take the extra hours: on equal lengths prefer the larger capacity.
      else if (len === (lengths[best.d] ?? 0) && c.cap > best.cap) best = c;
    }
    if (!best) return null;
    lengths[best.d] = (lengths[best.d] ?? 0) + 1;
  }
  return lengths;
}

interface Cell {
  classIdx: number;
  day: number;
  slot: number;
}

/** Generates a weekly timetable. */
export function solveTimetable(input: SolverInput): SolverResult {
  const weights = { ...PROFILE_WEIGHTS[input.profile], ...input.weights };
  const setup: SetupProblem[] = [];
  const classIndex = new Map(input.classes.map((c, i) => [c.id, i]));
  const teacherIndex = new Map(input.teachers.map((t, i) => [t.id, i]));
  const roomIndex = new Map((input.rooms ?? []).map((r, i) => [r.id, i]));
  for (const l of input.lessons) {
    if (!classIndex.has(l.classId)) setup.push({ kind: 'unknown_class', lessonId: l.id });
    for (const t of l.teacherIds)
      if (!teacherIndex.has(t))
        setup.push({ kind: 'unknown_teacher', lessonId: l.id, teacherId: t });
    const campus = input.classes[classIndex.get(l.classId) ?? -1]?.campusId;
    for (const r of l.roomIds ?? []) {
      const room = input.rooms?.[roomIndex.get(r) ?? -1];
      if (!room) setup.push({ kind: 'unknown_room', lessonId: l.id, roomId: r });
      else if (room.campusId && campus && room.campusId !== campus)
        setup.push({ kind: 'room_other_campus', lessonId: l.id, roomId: r });
    }
  }

  // Parallel sets: known lessons, one set each, one lesson per class, the same weekly hours.
  const lessonIndex = new Map(input.lessons.map((l, i) => [l.id, i]));
  const setOf = new Int32Array(input.lessons.length).fill(-1);
  const sets: { id: string; lessons: number[] }[] = [];
  for (const set of input.parallel ?? []) {
    const members: number[] = [];
    const classesSeen = new Set<string>();
    for (const id of new Set(set.lessonIds)) {
      const li = lessonIndex.get(id);
      if (li === undefined) {
        setup.push({ kind: 'parallel_unknown_lesson', setId: set.id, lessonId: id });
        continue;
      }
      if (setOf[li]! >= 0) {
        setup.push({ kind: 'parallel_twice', lessonId: id });
        continue;
      }
      const lesson = input.lessons[li]!;
      if (classesSeen.has(lesson.classId))
        setup.push({ kind: 'parallel_same_class', setId: set.id, classId: lesson.classId });
      classesSeen.add(lesson.classId);
      setOf[li] = sets.length;
      members.push(li);
    }
    if (new Set(members.map((li) => input.lessons[li]!.hours)).size > 1)
      setup.push({
        kind: 'parallel_hours_mismatch',
        setId: set.id,
        lessonIds: members.map((li) => input.lessons[li]!.id),
      });
    sets.push({ id: set.id, lessons: members });
  }
  // The teachers that count for each lesson: one teacher in more lessons of a set counts once.
  const ownTeachers = input.lessons.map((l) => [...new Set(l.teacherIds)]);
  for (const set of sets) {
    const seen = new Set<string>();
    for (const li of set.lessons) {
      ownTeachers[li] = ownTeachers[li]!.filter((t) => !seen.has(t));
      for (const t of ownTeachers[li]!) seen.add(t);
    }
  }

  // Loads that cannot fit, whatever the order: said before generating.
  const weekSlots = input.week.days.reduce((s, d) => s + slotsOfDay(input.week, d), 0);
  for (const t of input.teachers) {
    const hours = input.lessons
      .filter((_, li) => ownTeachers[li]!.includes(t.id))
      .reduce((s, l) => s + l.hours, 0);
    const capacity =
      input.week.days.reduce(
        (s, d) => s + Math.min(slotsOfDay(input.week, d), t.maxPerDay ?? 99),
        0,
      ) - (t.unavailable?.length ?? 0);
    if (hours > capacity)
      setup.push({ kind: 'teacher_overloaded', teacherId: t.id, hours, capacity });
  }
  // For every set of rooms, the lessons that can only use rooms inside it (Hall's condition).
  const roomSets = new Map<string, string[]>();
  for (const l of input.lessons)
    if (l.roomIds?.length) roomSets.set([...l.roomIds].sort().join('|'), [...l.roomIds].sort());
  for (const ids of roomSets.values()) {
    const hours = input.lessons
      .filter((l) => l.roomIds?.length && l.roomIds.every((r) => ids.includes(r)))
      .reduce((s, l) => s + l.hours, 0);
    const capacity = ids.length * weekSlots;
    if (hours > capacity) setup.push({ kind: 'rooms_insufficient', roomIds: ids, hours, capacity });
  }

  // 1. The skeleton of each class.
  const lengthsByClass: Record<string, Record<number, number>> = {};
  const cells: Cell[] = [];
  const cellsOfClass: number[][] = input.classes.map(() => []);
  input.classes.forEach((c, ci) => {
    const hours = input.lessons.filter((l) => l.classId === c.id).reduce((s, l) => s + l.hours, 0);
    const lengths = dayLengths(input.week, hours, c.maxPerDay);
    if (!lengths) {
      const capacity = input.week.days.reduce(
        (s, d) => s + Math.min(slotsOfDay(input.week, d), c.maxPerDay ?? 99),
        0,
      );
      setup.push({ kind: 'class_hours_mismatch', classId: c.id, lessonHours: hours, capacity });
      return;
    }
    lengthsByClass[c.id] = lengths;
    for (const d of input.week.days)
      for (let s = 1; s <= (lengths[d] ?? 0); s++) {
        cellsOfClass[ci]?.push(cells.length);
        cells.push({ classIdx: ci, day: d, slot: s });
      }
  });
  // Fixed hours: each in a cell of its class, one per cell, no more than the lesson's hours.
  const cellAt = new Map<string, number>();
  cells.forEach((c, i) => {
    cellAt.set(`${c.classIdx}|${c.day}|${c.slot}`, i);
  });
  const fixedCell = new Map<number, number>();
  const fixedCount = new Map<number, number>();
  for (const f of input.fixed ?? []) {
    const li = lessonIndex.get(f.lessonId);
    const lesson = li === undefined ? undefined : input.lessons[li];
    if (li === undefined || !lesson) {
      setup.push({ kind: 'fixed_unknown_lesson', lessonId: f.lessonId });
      continue;
    }
    const cell = cellAt.get(`${classIndex.get(lesson.classId)}|${f.day}|${f.slot}`);
    if (cell === undefined) {
      if (lengthsByClass[lesson.classId])
        setup.push({ kind: 'fixed_outside_day', lessonId: f.lessonId, day: f.day, slot: f.slot });
      continue;
    }
    if (fixedCell.has(cell)) {
      setup.push({ kind: 'fixed_twice', lessonId: f.lessonId, day: f.day, slot: f.slot });
      continue;
    }
    fixedCell.set(cell, li);
    fixedCount.set(li, (fixedCount.get(li) ?? 0) + 1);
  }
  for (const [li, count] of fixedCount) {
    const lesson = input.lessons[li]!;
    if (count > lesson.hours)
      setup.push({
        kind: 'fixed_over_hours',
        lessonId: lesson.id,
        fixed: count,
        hours: lesson.hours,
      });
  }

  const empty = {
    teacherGaps: 0,
    blocksBroken: 0,
    sameDayRepeats: 0,
    wishesUnmet: 0,
    unevenDays: 0,
  };
  if (setup.length > 0)
    return {
      ok: false,
      setup,
      placements: [],
      violations: [],
      costs: empty,
      dayLengths: {},
      search: { moves: 0, stoppedBy: 'moves' },
    };

  const lessons = input.lessons;
  const L = lessons.length;
  const lessonTeachers = ownTeachers.map((ids) => ids.map((t) => teacherIndex.get(t) ?? 0));
  const lessonRooms = lessons.map((l) => (l.roomIds ?? []).map((r) => roomIndex.get(r) ?? 0));
  const needsRoom = lessons.map((l) => (l.roomIds?.length ?? 0) > 0);
  const blockOf = lessons.map((l) => Math.max(1, l.block ?? 1));
  const maxDayOf = lessons.map((l) => l.maxPerDay ?? Math.max(2, l.block ?? 1));
  const days = input.week.days;
  const dayPos = new Map(days.map((d, i) => [d, i]));
  const D = days.length;
  const S = Math.max(...days.map((d) => slotsOfDay(input.week, d)));
  const T = input.teachers.length;

  // The cell of a class at a day and hour, -1 when the class has no lesson then.
  const C = input.classes.length;
  const cellIndex = new Int32Array(C * D * S).fill(-1);
  const cIdx = (ci: number, dp: number, s: number) => (ci * D + dp) * S + (s - 1);
  cells.forEach((c, i) => {
    cellIndex[cIdx(c.classIdx, dayPos.get(c.day)!, c.slot)] = i;
  });
  const lessonClass = lessons.map((l) => classIndex.get(l.classId)!);

  // 2. Initial fill: the fixed hours, then the parallel sets in the hours their classes have in
  // common, then per class lab and block lessons first, into consecutive cells.
  const cellLesson = new Int32Array(cells.length).fill(-1);
  const isFixed = new Uint8Array(cells.length);
  for (const [cell, lesson] of fixedCell) {
    cellLesson[cell] = lesson;
    isFixed[cell] = 1;
  }
  const placedCount = new Int32Array(L);
  for (const [li, count] of fixedCount) placedCount[li] = count;
  for (const set of [...sets].sort((a, b) => b.lessons.length - a.lessons.length)) {
    const first = set.lessons[0];
    if (first === undefined || set.lessons.length < 2) continue;
    const left = Math.min(...set.lessons.map((li) => lessons[li]!.hours - placedCount[li]!));
    // Hours free in every class of the set, in the order of the week.
    const common: { dp: number; s: number }[] = [];
    for (let dp = 0; dp < D; dp++)
      for (let s = 1; s <= S; s++)
        if (
          set.lessons.every((li) => {
            const cell = cellIndex[cIdx(lessonClass[li]!, dp, s)]!;
            return cell >= 0 && cellLesson[cell] === -1;
          })
        )
          common.push({ dp, s });
    const block = blockOf[first]!;
    let placed = 0;
    while (placed < left && common.length > 0) {
      const size = Math.min(block, left - placed);
      // A run of `size` common hours on one day, else the first common hours.
      const k = common.findIndex((start, j) =>
        Array.from({ length: size }, (_, x) => common[j + x]).every(
          (p, x) => p && p.dp === start.dp && p.s === start.s + x,
        ),
      );
      const take = common.splice(k >= 0 ? k : 0, size);
      for (const p of take)
        for (const li of set.lessons)
          cellLesson[cellIndex[cIdx(lessonClass[li]!, p.dp, p.s)]!] = li;
      placed += take.length;
    }
    for (const li of set.lessons) placedCount[li] = placedCount[li]! + placed;
  }
  input.classes.forEach((c, ci) => {
    const own = lessons
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => l.classId === c.id)
      .sort((a, b) => blockOf[b.i]! - blockOf[a.i]! || b.l.hours - a.l.hours);
    const free = (cellsOfClass[ci] ?? []).filter((cell) => cellLesson[cell] === -1);
    for (const { l, i } of own) {
      let left = l.hours - placedCount[i]!;
      while (left > 0) {
        const size = Math.min(blockOf[i]!, left);
        // A run of `size` free consecutive cells on one day, else any free cell.
        let run: number[] | null = null;
        for (let k = 0; k + size <= free.length && !run; k++) {
          const first = cells[free[k]!]!;
          const candidate = free.slice(k, k + size);
          if (
            candidate.every(
              (ci2, j) => cells[ci2]!.day === first.day && cells[ci2]!.slot === first.slot + j,
            )
          )
            run = candidate;
        }
        const take = run ?? free.slice(0, size);
        for (const cell of take) {
          cellLesson[cell] = i;
          free.splice(free.indexOf(cell), 1);
        }
        left -= take.length;
        if (take.length === 0) break;
      }
    }
  });

  // Occupancy: teacher × day × slot, and room-needing lessons per day × slot.
  const teacherAt = new Int16Array(T * D * S);
  const tIdx = (t: number, dp: number, s: number) => (t * D + dp) * S + (s - 1);
  const roomCells: Set<number>[] = Array.from({ length: D * S }, () => new Set());
  const rIdx = (dp: number, s: number) => dp * S + (s - 1);
  const lessonDayHours = new Int16Array(L * D);
  // Campuses (TOOL-1): which campus each lesson is in, and the teachers' hours per campus.
  const campusIds = [
    ...new Set(input.classes.flatMap((c) => (c.campusId ? [c.campusId] : []))),
  ].sort();
  const K = campusIds.length;
  const travel = input.campusTravelSlots;
  const campusRule = K > 1 && travel !== undefined && travel >= 0;
  const lessonCampus = lessons.map((l) => {
    const id = input.classes[classIndex.get(l.classId)!]?.campusId;
    return id ? campusIds.indexOf(id) : -1;
  });
  const teacherCampusAt = new Int16Array(campusRule ? T * D * S * K : 0);
  const kIdx = (t: number, dp: number, s: number, k: number) => tIdx(t, dp, s) * K + k;
  const apply = (cell: number, lesson: number, sign: 1 | -1) => {
    const c = cells[cell]!;
    const dp = dayPos.get(c.day)!;
    for (const t of lessonTeachers[lesson]!) teacherAt[tIdx(t, dp, c.slot)]! += sign;
    const k = lessonCampus[lesson]!;
    if (campusRule && k >= 0)
      for (const t of lessonTeachers[lesson]!) teacherCampusAt[kIdx(t, dp, c.slot, k)]! += sign;
    lessonDayHours[lesson * D + dp]! += sign;
    if (needsRoom[lesson]) {
      if (sign > 0) roomCells[rIdx(dp, c.slot)]!.add(cell);
      else roomCells[rIdx(dp, c.slot)]!.delete(cell);
    }
  };
  cellLesson.forEach((lesson, cell) => {
    if (lesson >= 0) apply(cell, lesson, 1);
  });

  const unavailable = new Uint8Array(T * D * S);
  input.teachers.forEach((t, ti) => {
    for (const u of t.unavailable ?? []) {
      const dp = dayPos.get(u.day);
      if (dp !== undefined && u.slot >= 1 && u.slot <= S) unavailable[tIdx(ti, dp, u.slot)] = 1;
    }
  });
  const wishes = input.teachers.map((t) => (input.respectWishes ? t.wishes : undefined));
  const maxGaps = input.teachers.map((t) => t.maxGapsPerDay);

  /**
   * The hours of a teacher's day that come too soon after an hour in another campus: the slot of
   * each arrival without the free hours to travel.
   */
  const travelBreaks = (t: number, dp: number): number[] => {
    if (!campusRule) return [];
    const out: number[] = [];
    let lastSlot = 0;
    let lastCampuses: number[] = [];
    for (let s = 1; s <= S; s++) {
      const here: number[] = [];
      for (let k = 0; k < K; k++) if (teacherCampusAt[kIdx(t, dp, s, k)]! > 0) here.push(k);
      if (here.length === 0) continue;
      const moved =
        here.length > 1 ||
        (lastSlot > 0 &&
          s - lastSlot - 1 < travel! &&
          here.some((k) => lastCampuses.some((j) => j !== k)));
      if (moved) out.push(s);
      lastSlot = s;
      lastCampuses = here;
    }
    return out;
  };

  // Cost of one teacher on one day: clashes, unavailability, overload, gaps, start/end wishes.
  const teacherDayCost = (t: number, dp: number) => {
    let cost = 0;
    let first = 0;
    let last = 0;
    let count = 0;
    const w = wishes[t];
    for (let s = 1; s <= S; s++) {
      const n = teacherAt[tIdx(t, dp, s)]!;
      if (n === 0) continue;
      if (n > 1) cost += HARD * (n - 1);
      if (unavailable[tIdx(t, dp, s)]) cost += HARD * n;
      if (w?.startFrom && s < w.startFrom) cost += weights.wish;
      if (w?.endBy && s > w.endBy) cost += weights.wish;
      if (!first) first = s;
      last = s;
      count += 1;
    }
    const max = input.teachers[t]!.maxPerDay;
    if (max && count > max) cost += HARD * (count - max);
    if (count > 0) {
      const gaps = last - first + 1 - count;
      cost += weights.gap * gaps;
      const most = maxGaps[t];
      if (most !== undefined && gaps > most) cost += HARD * (gaps - most);
    }
    if (campusRule) cost += HARD * travelBreaks(t, dp).length;
    return cost;
  };
  // The week of a teacher: the free day among the wished ones.
  const teacherWeekCost = (t: number) => {
    const among = wishes[t]?.freeDayAmong;
    if (!among?.length) return 0;
    const freeOne = among.some((d) => {
      const dp = dayPos.get(d);
      if (dp === undefined) return true;
      for (let s = 1; s <= S; s++) if (teacherAt[tIdx(t, dp, s)]! > 0) return false;
      return true;
    });
    return freeOne ? 0 : weights.wish * 3;
  };
  // A lesson on a day: too many hours, hours not consecutive, blocks broken.
  const lessonDayCost = (lesson: number, dp: number) => {
    const h = lessonDayHours[lesson * D + dp]!;
    if (h === 0) return 0;
    let cost = 0;
    if (h > maxDayOf[lesson]!) cost += HARD * (h - maxDayOf[lesson]!);
    const block = blockOf[lesson]!;
    if (block > 1) {
      if (h % block !== 0) cost += weights.block;
    } else if (h > 1) cost += weights.repeat * (h - 1);
    // Hours of the same lesson on a day should touch.
    const ci = lessons[lesson]!;
    const ci0 = classIndex.get(ci.classId)!;
    let first = 0;
    let last = 0;
    for (const cell of cellsOfClass[ci0]!) {
      const c = cells[cell]!;
      if (c.day !== days[dp] || cellLesson[cell] !== lesson) continue;
      if (!first || c.slot < first) first = c.slot;
      if (c.slot > last) last = c.slot;
    }
    if (last - first + 1 > h)
      cost += (block > 1 ? weights.block : weights.repeat) * (last - first + 1 - h);
    return cost;
  };
  // Rooms in one hour: the lessons that need one must each get a different allowed room.
  const roomSlotCost = (dp: number, s: number) => {
    const here = [...roomCells[rIdx(dp, s)]!];
    if (here.length === 0) return 0;
    return (
      HARD * (here.length - matchRooms(here.map((cell) => lessonRooms[cellLesson[cell]!]!)).matched)
    );
  };

  // A parallel set: the hours of its lessons that not every class of the set has at that time.
  const apartOf = (set: number): { dp: number; s: number }[] => {
    const members = sets[set]!.lessons;
    if (members.length < 2) return [];
    const count = new Map<number, number>();
    for (const li of members)
      for (const cell of cellsOfClass[lessonClass[li]!]!) {
        if (cellLesson[cell] !== li) continue;
        const c = cells[cell]!;
        const key = rIdx(dayPos.get(c.day)!, c.slot);
        count.set(key, (count.get(key) ?? 0) + 1);
      }
    const apart: { dp: number; s: number }[] = [];
    for (const [key, n] of count)
      if (n < members.length) apart.push({ dp: Math.floor(key / S), s: (key % S) + 1 });
    return apart.sort((a, b) => a.dp - b.dp || a.s - b.s);
  };
  const setCost = (set: number) => HARD * apartOf(set).length;

  // Cost caches.
  const tdCost = new Float64Array(T * D);
  const twCost = new Float64Array(T);
  const ldCost = new Float64Array(L * D);
  const rsCost = new Float64Array(D * S);
  const psCost = new Float64Array(sets.length);
  for (let t = 0; t < T; t++) {
    for (let dp = 0; dp < D; dp++) tdCost[t * D + dp] = teacherDayCost(t, dp);
    twCost[t] = teacherWeekCost(t);
  }
  for (let l = 0; l < L; l++)
    for (let dp = 0; dp < D; dp++) ldCost[l * D + dp] = lessonDayCost(l, dp);
  for (let dp = 0; dp < D; dp++)
    for (let s = 1; s <= S; s++) rsCost[rIdx(dp, s)] = roomSlotCost(dp, s);
  for (let g = 0; g < sets.length; g++) psCost[g] = setCost(g);
  let total =
    tdCost.reduce((a, b) => a + b, 0) +
    twCost.reduce((a, b) => a + b, 0) +
    ldCost.reduce((a, b) => a + b, 0) +
    rsCost.reduce((a, b) => a + b, 0) +
    psCost.reduce((a, b) => a + b, 0);

  // 3. Local search: swap two hours of the same class; with a parallel set in either hour, the
  // same two hours of every class of the set (and of the sets met there) swap together.
  const random = rng(input.seed ?? 1);
  const iterations = input.iterations ?? 200_000;
  const startTemp = 50;
  // Fixed hours never move.
  const swappable = cellsOfClass
    .map((list) => list.filter((cell) => !isFixed[cell]))
    .filter((list) => list.length > 1);
  /** The pairs of cells a move from `a` to `b` exchanges, or null when it cannot be made. */
  const movePairs = (a: number, b: number): number[] | null => {
    const ca = cells[a]!;
    const cb = cells[b]!;
    if (sets.length === 0) return [a, b];
    const da = dayPos.get(ca.day)!;
    const db = dayPos.get(cb.day)!;
    const classes = [ca.classIdx];
    const seen = new Set(classes);
    const pairs: number[] = [];
    for (let k = 0; k < classes.length; k++) {
      const ci = classes[k]!;
      const x = cellIndex[cIdx(ci, da, ca.slot)]!;
      const y = cellIndex[cIdx(ci, db, cb.slot)]!;
      if (x < 0 || y < 0 || isFixed[x] || isFixed[y]) return null;
      pairs.push(x, y);
      for (const cell of [x, y]) {
        const set = setOf[cellLesson[cell]!]!;
        if (set < 0) continue;
        for (const li of sets[set]!.lessons) {
          const other = lessonClass[li]!;
          if (!seen.has(other)) {
            seen.add(other);
            classes.push(other);
          }
        }
      }
    }
    return pairs;
  };
  const recompute = (pairs: readonly number[]) => {
    const dps = new Set<number>();
    const ts = new Set<number>();
    const ls = new Set<number>();
    const gs = new Set<number>();
    for (const cell of pairs) {
      dps.add(dayPos.get(cells[cell]!.day)!);
      const lesson = cellLesson[cell]!;
      ls.add(lesson);
      if (setOf[lesson]! >= 0) gs.add(setOf[lesson]!);
      for (const t of lessonTeachers[lesson]!) ts.add(t);
    }
    let delta = 0;
    for (const t of ts) {
      for (const dp of dps) {
        const next = teacherDayCost(t, dp);
        delta += next - tdCost[t * D + dp]!;
        tdCost[t * D + dp] = next;
      }
      const week = teacherWeekCost(t);
      delta += week - twCost[t]!;
      twCost[t] = week;
    }
    for (const l of ls)
      for (const dp of dps) {
        const next = lessonDayCost(l, dp);
        delta += next - ldCost[l * D + dp]!;
        ldCost[l * D + dp] = next;
      }
    const slots = new Set<number>();
    for (const cell of pairs) {
      const c = cells[cell]!;
      slots.add(rIdx(dayPos.get(c.day)!, c.slot));
    }
    for (const key of slots) {
      const next = roomSlotCost(Math.floor(key / S), (key % S) + 1);
      delta += next - rsCost[key]!;
      rsCost[key] = next;
    }
    for (const g of gs) {
      const next = setCost(g);
      delta += next - psCost[g]!;
      psCost[g] = next;
    }
    return delta;
  };
  const swap = (pairs: readonly number[]) => {
    for (let k = 0; k < pairs.length; k += 2) {
      const a = pairs[k]!;
      const b = pairs[k + 1]!;
      const la = cellLesson[a]!;
      const lb = cellLesson[b]!;
      if (la === lb) continue;
      apply(a, la, -1);
      apply(b, lb, -1);
      cellLesson[a] = lb;
      cellLesson[b] = la;
      apply(a, lb, 1);
      apply(b, la, 1);
    }
  };
  const clock = input.clock ?? Date.now;
  const deadline = input.timeBudgetMs === undefined ? null : clock() + input.timeBudgetMs;
  let moves = 0;
  let stoppedBy: 'moves' | 'solved' | 'time' = 'moves';
  for (let it = 0; it < iterations && swappable.length > 0; it++) {
    if (total <= 0) {
      stoppedBy = 'solved';
      break;
    }
    // The clock and the progress every 1024 moves: cheap, and often enough for a page.
    if ((it & 1023) === 0 && it > 0) {
      input.onProgress?.(it, iterations);
      if (deadline !== null && clock() >= deadline) {
        stoppedBy = 'time';
        break;
      }
    }
    moves = it + 1;
    const list = swappable[Math.floor(random() * swappable.length)]!;
    const a = list[Math.floor(random() * list.length)]!;
    const b = list[Math.floor(random() * list.length)]!;
    if (a === b || cellLesson[a] === cellLesson[b]) continue;
    const pairs = movePairs(a, b);
    if (!pairs) continue;
    swap(pairs);
    const delta = recompute(pairs);
    const temp = startTemp * (1 - it / iterations) + 0.01;
    if (delta <= 0 || random() < Math.exp(-delta / temp)) {
      total += delta;
    } else {
      swap(pairs);
      total += delta + recompute(pairs);
    }
  }

  // 4. The report.
  const violations: Violation[] = [];
  const costs = { ...empty };
  for (let t = 0; t < T; t++) {
    const teacherId = input.teachers[t]!.id;
    for (let dp = 0; dp < D; dp++) {
      let count = 0;
      let first = 0;
      let last = 0;
      for (let s = 1; s <= S; s++) {
        const n = teacherAt[tIdx(t, dp, s)]!;
        if (n === 0) continue;
        if (n > 1) violations.push({ kind: 'teacher_clash', teacherId, day: days[dp]!, slot: s });
        if (unavailable[tIdx(t, dp, s)])
          violations.push({ kind: 'teacher_unavailable', teacherId, day: days[dp]!, slot: s });
        const w = wishes[t];
        if ((w?.startFrom && s < w.startFrom) || (w?.endBy && s > w.endBy)) costs.wishesUnmet += 1;
        if (!first) first = s;
        last = s;
        count += 1;
      }
      const max = input.teachers[t]!.maxPerDay;
      if (max && count > max)
        violations.push({ kind: 'teacher_day_overload', teacherId, day: days[dp]!, hours: count });
      const gaps = count ? last - first + 1 - count : 0;
      costs.teacherGaps += gaps;
      const most = maxGaps[t];
      if (most !== undefined && gaps > most)
        violations.push({ kind: 'teacher_gaps_over', teacherId, day: days[dp]!, gaps });
      for (const slot of travelBreaks(t, dp))
        violations.push({ kind: 'campus_travel', teacherId, day: days[dp]!, slot });
    }
    if (twCost[t]! > 0) costs.wishesUnmet += 1;
  }
  for (let l = 0; l < L; l++)
    for (let dp = 0; dp < D; dp++) {
      const h = lessonDayHours[l * D + dp]!;
      if (h > maxDayOf[l]!)
        violations.push({
          kind: 'subject_day_overload',
          lessonId: lessons[l]!.id,
          day: days[dp]!,
          hours: h,
        });
      if (blockOf[l]! > 1 && h > 0 && (h % blockOf[l]! !== 0 || ldCost[l * D + dp]! > 0))
        costs.blocksBroken += 1;
      if (blockOf[l] === 1 && h > 1) costs.sameDayRepeats += h - 1;
    }
  const roomOf = new Map<number, string | null>();
  for (let dp = 0; dp < D; dp++)
    for (let s = 1; s <= S; s++) {
      const here = [...roomCells[rIdx(dp, s)]!];
      if (here.length === 0) continue;
      const { matched, assignment } = matchRooms(
        here.map((cell) => lessonRooms[cellLesson[cell]!]!),
      );
      here.forEach((cell, k) => {
        const r = assignment[k];
        roomOf.set(cell, r === undefined || r < 0 ? null : (input.rooms?.[r]?.id ?? null));
      });
      if (matched < here.length)
        violations.push({
          kind: 'room_shortage',
          day: days[dp]!,
          slot: s,
          lessonIds: here.map((cell) => lessons[cellLesson[cell]!]!.id),
        });
    }
  sets.forEach((set, g) => {
    for (const p of apartOf(g))
      violations.push({ kind: 'parallel_apart', setId: set.id, day: days[p.dp]!, slot: p.s });
  });
  for (const [classId, lengths] of Object.entries(lengthsByClass)) {
    const values = Object.values(lengths);
    costs.unevenDays += Math.max(...values) - Math.min(...values) > 2 ? 1 : 0;
    void classId;
  }

  const placements: Placement[] = [];
  cellLesson.forEach((lesson, cell) => {
    if (lesson < 0) return;
    const c = cells[cell]!;
    placements.push({
      lessonId: lessons[lesson]!.id,
      day: c.day,
      slot: c.slot,
      roomId: roomOf.get(cell) ?? null,
    });
  });
  placements.sort(
    (a, b) => a.day - b.day || a.slot - b.slot || a.lessonId.localeCompare(b.lessonId),
  );
  return {
    ok: violations.length === 0,
    setup: [],
    placements,
    violations,
    costs,
    dayLengths: lengthsByClass,
    search: { moves, stoppedBy },
  };
}

/**
 * Bipartite matching of the lessons of one hour to rooms (Kuhn's algorithm): `allowed[k]` are the
 * room indexes lesson k may use. Returns how many got a room and which.
 */
export function matchRooms(allowed: readonly (readonly number[])[]): {
  matched: number;
  assignment: number[];
} {
  const roomOwner = new Map<number, number>();
  const assignment = allowed.map(() => -1);
  const tryAssign = (k: number, seen: Set<number>): boolean => {
    for (const r of allowed[k]!) {
      if (seen.has(r)) continue;
      seen.add(r);
      const owner = roomOwner.get(r);
      if (owner === undefined || tryAssign(owner, seen)) {
        roomOwner.set(r, k);
        assignment[k] = r;
        return true;
      }
    }
    return false;
  };
  let matched = 0;
  for (let k = 0; k < allowed.length; k++) if (tryAssign(k, new Set())) matched += 1;
  return { matched, assignment };
}
