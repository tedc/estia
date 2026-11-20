import {
  type Anticipation,
  absenceCovers,
  anticipations,
  type ClassDayLesson,
  type CoverCandidate,
  type CoverOptions,
  type CoverReason,
  classChangeSlot,
  classDayChanges,
  contestedHours,
  coverReasons,
  DEFAULT_COVER_CRITERIA,
  DEFAULT_COVER_OPTIONS,
  rankCandidates,
} from './cover';
import { isoWeekday } from './timetable';
import type { CoverCriterion } from './vocabulary';

/**
 * The cover of a day worked out from plain data (TOOL-2): the same steps as the register's
 * dashboard (`CoverService.dashboardIn`), for the tool «Supplenze» that lives alone in a browser
 * with a timetable and a list of teachers from files. The pieces both use are here, so a rule
 * changes in one place: what a teacher's own lessons leave of an hour (`teacherHourState`),
 * whether a co-teacher keeps the class (`coTeacherCovers`), where a teacher is around the hour
 * (`hourPosition`); the ranking, the reasons and the contested hours are those of `cover.ts`.
 */

/**
 * What a teacher's own lessons leave of an hour: none (`free`), all with their class away
 * (`freed`), support lessons whose followed students are all away (`followed`), a support lesson
 * in the class to cover (`in_class`), or a lesson to keep (`busy`).
 */
export type HourState = 'free' | 'freed' | 'followed' | 'in_class' | 'busy';

/** One of the teacher's own lessons in the hour, as the register (or the tool) knows it. */
export interface OwnLessonInHour {
  classGroupId: string;
  support: boolean;
  /** The class is not in school in that hour (closed, on a trip, entered later, …). */
  away: boolean;
  /** For a support lesson: its followed students (with a PEI) are all away. */
  followedAway: boolean;
}

export function teacherHourState(
  here: readonly OwnLessonInHour[],
  classToCover: string,
): HourState {
  if (here.length === 0) return 'free';
  const states: HourState[] = here.map((l) =>
    l.away
      ? 'freed'
      : !l.support
        ? 'busy'
        : l.followedAway
          ? 'followed'
          : l.classGroupId === classToCover
            ? 'in_class'
            : 'busy',
  );
  if (states.includes('busy')) return 'busy';
  if (states.every((s) => s === 'freed')) return 'freed';
  if (states.every((s) => s === 'freed' || s === 'followed')) return 'followed';
  return 'in_class';
}

/**
 * In co-teaching the class is not left alone if the other teacher of the hour is there. A
 * support teacher does not count for a curricular post: they are there for a student. For an
 * absent support teacher only another support teacher in the class counts.
 */
export function coTeacherCovers(
  others: readonly { teachingId: string; teacherId: string; support: boolean }[],
  teachingId: string,
  absent: (teacherId: string) => boolean,
  supportPost: boolean,
): boolean {
  return others.some(
    (o) => o.teachingId !== teachingId && !absent(o.teacherId) && o.support === supportPost,
  );
}

/**
 * Where a free teacher is around the hour to cover, from their lessons of the day still on (not
 * away): at school before it or teaching right after it (`atSchool`); a lesson next to it in
 * another plesso (`campusChange`); teaching in more plessi with no lesson next to it, so they may
 * be elsewhere (`checkCampus`).
 */
export function hourPosition(
  present: readonly { slot: number; campusId: string | null }[],
  slot: number,
  classCampusId: string | null,
  campusCount: number,
): { atSchool: boolean; campusChange: boolean; checkCampus: boolean } {
  const next = (l: { slot: number }) => Math.abs(l.slot - slot) === 1;
  return {
    atSchool: present.some((l) => l.slot < slot || l.slot === slot + 1),
    campusChange: present.some(
      (l) =>
        next(l) && l.campusId !== null && classCampusId !== null && l.campusId !== classCampusId,
    ),
    checkCampus: campusCount > 1 && !present.some(next),
  };
}

// The day from plain data -----------------------------------------------------------------------

export interface DayTeacher {
  id: string;
  name: string;
}

export interface DayClass {
  id: string;
  /** As people write it: «2ª A». */
  name: string;
  /** The section (corso), for «insegna nella sezione». */
  section: string;
  campusId: string | null;
}

/** One hour of the weekly timetable: a teaching post (teacher, class, subject) in a slot. */
export interface DayLesson {
  /** The post: the same teacher, class and subject share it across the week. */
  teachingId: string;
  weekday: number;
  slot: number;
  classGroupId: string;
  teacherId: string;
  subjectName: string;
  support: boolean;
  durationMinutes: number;
}

/** An «ora a disposizione» of the week, with the school's type (null: untyped). */
export interface DayAvailability {
  teacherId: string;
  weekday: number;
  slot: number;
  typeId: string | null;
}

/** An absence of the day: the hours, or the whole day (both null). Never why. */
export interface DayAbsence {
  teacherId: string;
  fromSlot: number | null;
  toSlot: number | null;
}

/** A class not in school (trip, stage, closed): the hours, or the whole day (both null). */
export interface DayClassAway {
  classGroupId: string;
  fromSlot: number | null;
  toSlot: number | null;
}

/** What the person who decides chose for an hour to cover. */
export type DayChoice =
  | { kind: 'cover'; teachingId: string; slot: number; teacherId: string }
  /** `teacherId` does now their lesson of `movedSlot` in the class, which leaves before it. */
  | { kind: 'anticipation'; teachingId: string; slot: number; teacherId: string; movedSlot: number }
  | { kind: 'late_entry' | 'early_exit'; teachingId: string; slot: number };

export interface CoverDayInput {
  date: string;
  teachers: readonly DayTeacher[];
  classes: readonly DayClass[];
  lessons: readonly DayLesson[];
  availability: readonly DayAvailability[];
  /** The school's types of hours at disposal, in the school's order. */
  availabilityTypes: readonly { id: string; name: string }[];
  absences: readonly DayAbsence[];
  classesAway: readonly DayClassAway[];
  /** Minutes each teacher owes in the hour bank (positive: to recover). */
  owedMinutes: Readonly<Record<string, number>>;
  /** Substitutions done this month before this day. */
  substitutionsThisMonth: Readonly<Record<string, number>>;
  choices: readonly DayChoice[];
  criteria?: readonly CoverCriterion[];
  options?: CoverOptions;
  /** Only this plesso: its classes, and the teachers who teach in it or have no class at all. */
  campusId?: string | null;
}

export interface CoverDayHour {
  teachingId: string;
  classGroupId: string;
  className: string;
  subjectName: string;
  slot: number;
  durationMinutes: number;
  absentTeacherId: string;
  absentTeacherName: string;
}

export interface DayCandidate extends CoverCandidate {
  displayName: string;
  availableType: { id: string; name: string } | null;
  reasons: CoverReason[];
}

export interface DayCover {
  date: string;
  uncovered: (CoverDayHour & {
    supportPost: boolean;
    contested: boolean;
    candidates: DayCandidate[];
    anticipations: (Anticipation & { displayName: string; subjectName: string })[];
    lateEntry: boolean;
    earlyExit: boolean;
  })[];
  covered: (CoverDayHour & {
    kind: 'cover' | 'anticipation';
    substituteId: string;
    substituteName: string;
    movedSlot: number | null;
  })[];
  resolved: (CoverDayHour & { kind: 'late_entry' | 'early_exit' })[];
  classChanges: {
    classGroupId: string;
    className: string;
    campusId: string | null;
    kind: 'late_entry' | 'early_exit';
    fromSlot: number;
    toSlot: number;
    atSlot: number;
  }[];
}

const inSpan = (span: { fromSlot: number | null; toSlot: number | null }, slot: number) =>
  span.fromSlot === null || span.toSlot === null
    ? true
    : slot >= span.fromSlot && slot <= span.toSlot;

/**
 * The hours the absences of `date` leave to cover, with the free teachers for each best first by
 * the school's criteria, the hours already covered and those solved by moving the class. Choices
 * for hours no longer to cover (the absence was taken back) are left out.
 */
export function coverDay(input: CoverDayInput): DayCover {
  const { date } = input;
  const options = input.options ?? DEFAULT_COVER_OPTIONS;
  const criteria = input.criteria ?? DEFAULT_COVER_CRITERIA;
  const weekday = isoWeekday(date);
  const classOf = new Map(input.classes.map((c) => [c.id, c]));
  const nameOf = new Map(input.teachers.map((t) => [t.id, t.name]));
  const absentAt = (teacherId: string, slot: number) =>
    input.absences.some(
      (a) =>
        a.teacherId === teacherId &&
        absenceCovers({ startsOn: date, endsOn: date, ...a }, date, slot),
    );
  const today = input.lessons.filter((l) => l.weekday === weekday);
  // Only the choices on an hour still left by an absence count: one whose absence was taken back
  // or narrowed, or whose class went away, no longer holds its substitute nor moves the class.
  const choices = input.choices.filter((c) => {
    const lesson = today.find((l) => l.teachingId === c.teachingId && l.slot === c.slot);
    return (
      lesson !== undefined &&
      absentAt(lesson.teacherId, c.slot) &&
      !input.classesAway.some((a) => a.classGroupId === lesson.classGroupId && inSpan(a, c.slot))
    );
  });
  const choiceAt = (teachingId: string, slot: number) =>
    choices.find((c) => c.teachingId === teachingId && c.slot === slot);

  // The class's hours away: trips and closures, the late entries and early exits chosen, the hour
  // an anticipation moves.
  const classChoices = choices.flatMap((c) => {
    const lesson = today.find((l) => l.teachingId === c.teachingId && l.slot === c.slot);
    if (!lesson) return [];
    if (c.kind === 'late_entry' || c.kind === 'early_exit')
      return [{ classGroupId: lesson.classGroupId, kind: c.kind, slot: c.slot }];
    if (c.kind === 'anticipation')
      return [
        { classGroupId: lesson.classGroupId, kind: 'early_exit' as const, slot: c.movedSlot },
      ];
    return [];
  });
  const awayAt = (classGroupId: string, slot: number) =>
    input.classesAway.some((a) => a.classGroupId === classGroupId && inSpan(a, slot)) ||
    classChoices.some((c) => c.classGroupId === classGroupId && c.slot === slot);

  const lessonsOf = new Map<string, (DayLesson & { away: boolean })[]>();
  const classLessons = new Map<string, ClassDayLesson[]>();
  for (const l of today) {
    const away = awayAt(l.classGroupId, l.slot);
    lessonsOf.set(l.teacherId, [...(lessonsOf.get(l.teacherId) ?? []), { ...l, away }]);
    classLessons.set(l.classGroupId, [
      ...(classLessons.get(l.classGroupId) ?? []),
      { slot: l.slot, teacherId: l.teacherId, teachingId: l.teachingId, support: l.support, away },
    ]);
  }
  const sections = new Map<string, Set<string>>();
  const classesTaught = new Map<string, Set<string>>();
  const campuses = new Map<string, Set<string>>();
  const supportTeachers = new Set<string>();
  for (const l of input.lessons) {
    const cls = classOf.get(l.classGroupId);
    if (!cls) continue;
    sections.set(l.teacherId, (sections.get(l.teacherId) ?? new Set()).add(cls.section));
    classesTaught.set(l.teacherId, (classesTaught.get(l.teacherId) ?? new Set()).add(cls.id));
    const mine = campuses.get(l.teacherId) ?? new Set<string>();
    if (cls.campusId) mine.add(cls.campusId);
    campuses.set(l.teacherId, mine);
    if (l.support) supportTeachers.add(l.teacherId);
  }
  const campusId = input.campusId ?? null;
  const inCampus = (teacherId: string) => {
    const mine = campuses.get(teacherId);
    return !campusId || !mine || mine.size === 0 || mine.has(campusId);
  };
  const teachers = input.teachers.filter((t) => inCampus(t.id));
  const substituting = new Set(
    choices.flatMap((c) =>
      c.kind === 'cover' || c.kind === 'anticipation' ? [`${c.teacherId}:${c.slot}`] : [],
    ),
  );
  const anticipated = new Set(
    choices.flatMap((c) => (c.kind === 'anticipation' ? [`${c.teacherId}:${c.movedSlot}`] : [])),
  );
  const typeRank = new Map(input.availabilityTypes.map((t, i) => [t.id, { ...t, position: i }]));

  const found: Omit<DayCover['uncovered'][number], 'contested'>[] = [];
  const covered: DayCover['covered'] = [];
  const resolved: DayCover['resolved'] = [];
  for (const absentId of [...new Set(input.absences.map((a) => a.teacherId))]) {
    for (const entry of today.filter((l) => l.teacherId === absentId)) {
      if (!absentAt(absentId, entry.slot)) continue;
      const cls = classOf.get(entry.classGroupId);
      if (!cls) continue;
      if (campusId && cls.campusId !== campusId) continue;
      if (input.classesAway.some((a) => a.classGroupId === cls.id && inSpan(a, entry.slot)))
        continue;
      const supportPost = entry.support;
      const others = today.filter((l) => l.classGroupId === cls.id && l.slot === entry.slot);
      if (coTeacherCovers(others, entry.teachingId, (id) => absentAt(id, entry.slot), supportPost))
        continue;
      const hour: CoverDayHour = {
        teachingId: entry.teachingId,
        classGroupId: cls.id,
        className: cls.name,
        subjectName: entry.subjectName,
        slot: entry.slot,
        durationMinutes: entry.durationMinutes,
        absentTeacherId: absentId,
        absentTeacherName: nameOf.get(absentId) ?? absentId,
      };
      const choice = choiceAt(entry.teachingId, entry.slot);
      if (choice?.kind === 'late_entry' || choice?.kind === 'early_exit') {
        resolved.push({ ...hour, kind: choice.kind });
        continue;
      }
      if (choice?.kind === 'cover' || choice?.kind === 'anticipation') {
        covered.push({
          ...hour,
          kind: choice.kind,
          substituteId: choice.teacherId,
          substituteName: nameOf.get(choice.teacherId) ?? choice.teacherId,
          movedSlot: choice.kind === 'anticipation' ? choice.movedSlot : null,
        });
        continue;
      }
      const candidates: DayCandidate[] = [];
      for (const t of teachers) {
        if (t.id === absentId || absentAt(t.id, entry.slot)) continue;
        const own = lessonsOf.get(t.id) ?? [];
        const here = own
          .filter((l) => l.slot === entry.slot)
          .map((l) => ({ ...l, followedAway: false }));
        const state = teacherHourState(here, cls.id);
        if (state === 'busy') continue;
        if (substituting.has(`${t.id}:${entry.slot}`)) continue;
        if (anticipated.has(`${t.id}:${entry.slot}`)) continue;
        const present = own
          .filter((l) => !l.away)
          .map((l) => ({ slot: l.slot, campusId: classOf.get(l.classGroupId)?.campusId ?? null }));
        const slotAvailability = input.availability.find(
          (a) => a.teacherId === t.id && a.weekday === weekday && a.slot === entry.slot,
        );
        const type = slotAvailability?.typeId ? typeRank.get(slotAvailability.typeId) : undefined;
        const candidate: CoverCandidate = {
          teacherId: t.id,
          available: Boolean(slotAvailability),
          availableRank: type ? type.position : null,
          owedMinutes: input.owedMinutes[t.id] ?? 0,
          substitutionsThisMonth: input.substitutionsThisMonth[t.id] ?? 0,
          teachesClass: classesTaught.get(t.id)?.has(cls.id) ?? false,
          freed: state === 'freed',
          sameSection: sections.get(t.id)?.has(cls.section) ?? false,
          ...hourPosition(present, entry.slot, cls.campusId, campuses.get(t.id)?.size ?? 0),
          supportTeacher: supportTeachers.has(t.id),
          supportInClass: state === 'in_class',
          followedStudentAbsent: state === 'followed',
        };
        candidates.push({
          ...candidate,
          displayName: t.name,
          availableType: type ? { id: type.id, name: type.name } : null,
          reasons: coverReasons(candidate, { absentIsSupport: supportPost }),
        });
      }
      const lessonsOfClass = classLessons.get(cls.id) ?? [];
      const free = new Set(candidates.filter((c) => !c.supportInClass).map((c) => c.teacherId));
      found.push({
        ...hour,
        supportPost,
        candidates: rankCandidates(candidates, { absentIsSupport: supportPost }, criteria),
        anticipations: anticipations(entry.slot, lessonsOfClass, (id) => free.has(id), options).map(
          (a) => ({
            ...a,
            displayName: nameOf.get(a.teacherId) ?? a.teacherId,
            subjectName: today.find((l) => l.teachingId === a.teachingId)?.subjectName ?? '',
          }),
        ),
        ...classDayChanges(entry.slot, lessonsOfClass, options),
      });
    }
  }
  const byHour = (a: { slot: number; className: string }, b: typeof a) =>
    a.slot - b.slot || a.className.localeCompare(b.className, 'it');
  const contested = contestedHours(found);
  const uncovered = found
    .map((h, i) => ({ ...h, contested: contested[i] ?? false }))
    // An hour nobody can take comes first: it needs a decision outside the list.
    .sort(
      (a, b) => Number(a.candidates.length > 0) - Number(b.candidates.length > 0) || byHour(a, b),
    );
  covered.sort(byHour);
  resolved.sort(byHour);

  const rows = new Map<string, DayCover['classChanges'][number]>();
  for (const c of classChoices) {
    const cls = classOf.get(c.classGroupId);
    if (!cls || (campusId && cls.campusId !== campusId)) continue;
    const key = `${cls.id}:${c.kind}`;
    const row = rows.get(key);
    if (row) {
      row.fromSlot = Math.min(row.fromSlot, c.slot);
      row.toSlot = Math.max(row.toSlot, c.slot);
      continue;
    }
    rows.set(key, {
      classGroupId: cls.id,
      className: cls.name,
      campusId: cls.campusId,
      kind: c.kind,
      fromSlot: c.slot,
      toSlot: c.slot,
      atSlot: classChangeSlot(c.kind, classLessons.get(cls.id) ?? []),
    });
  }
  const classChanges = [...rows.values()].sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) || a.atSlot - b.atSlot || a.className.localeCompare(b.className),
  );
  return { date, uncovered, covered, resolved, classChanges };
}
