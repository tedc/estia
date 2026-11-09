import type { OutOfClassSpan } from './presence';
import type { AttendanceKind } from './vocabulary';

/**
 * The absences of a student in the lessons of one subject (REG-9): «nelle mie ore». A teacher
 * sees how many of their hours the student missed, the scrutinio and the pagella can show the
 * hours of absence per subject. The same acts as the validity of the year (`attendance.ts`),
 * read lesson by lesson instead of day by day.
 */

/** A lesson of the subject held in the student's class. */
export interface SubjectLessonInput {
  id: string;
  date: string;
  slot: number;
  durationMinutes: number;
  /** The group the lesson was for (religion, a language); null = the whole class. */
  studyGroupId: string | null;
  /** When the lesson starts, minutes after midnight (the school's bell times); null if unknown. */
  start: number | null;
  /** A cancelled lesson does not count (usually filtered out before). */
  cancelled?: boolean;
}

/** An act of the day about the student: absence, late entry, early exit, hourly absence. */
export interface SubjectDayEvent {
  id: string;
  kind: AttendanceKind;
  /** Late entry: first hour attended; early exit: first hour missed; hourly absence: the hour. */
  slot: number | null;
  /** When it happened, minutes after midnight; null if unknown. */
  clock: number | null;
}

/** What the register knows of the student on one day. */
export interface SubjectStudentDay {
  events: readonly SubjectDayEvent[];
  /** Hours out of class for an activity of the school (PCTO, a trip): present, not absent. */
  outOfClass: readonly Pick<OutOfClassSpan, 'fromSlot' | 'toSlot'>[];
}

export interface SubjectStudentInput {
  /** The spans the student was enrolled in the class (`endsOn` null: still enrolled). */
  enrolments: readonly { startsOn: string; endsOn: string | null }[];
  /** The study groups the student belongs to. */
  groups: readonly string[];
  /** The acts of the student by day (YYYY-MM-DD); a day missing has none. */
  days: ReadonlyMap<string, SubjectStudentDay>;
}

/**
 * The school's choice (`schools.subject_absence_*`) on a lesson missed in part (a late entry or
 * an early exit in the middle of the hour). Default: the minutes missed count as they are.
 */
export interface SubjectAbsenceOptions {
  /**
   * From how many minutes missed a lesson missed in part counts as a whole lesson missed;
   * null: never, the minutes count as they are.
   */
  wholeLessonFromMinutes: number | null;
  /** Below that threshold the minutes missed still count (true) or the lesson is not missed. */
  shortCounts: boolean;
}

export const DEFAULT_SUBJECT_ABSENCE_OPTIONS: SubjectAbsenceOptions = {
  wholeLessonFromMinutes: null,
  shortCounts: true,
};

/** The threshold is whole minutes from 1 to 120, or none. */
export function checkSubjectAbsenceOptions(options: SubjectAbsenceOptions): boolean {
  const from = options.wholeLessonFromMinutes;
  return from === null || (Number.isInteger(from) && from >= 1 && from <= 120);
}

export interface MissedLesson {
  lessonId: string;
  date: string;
  slot: number;
  durationMinutes: number;
  /** The minutes that count, after the school's choice. */
  missedMinutes: number;
  /** The minutes actually missed. */
  actualMinutes: number;
  reason: AttendanceKind;
  /** The act it comes from (its justification is that of the act). */
  eventId: string;
}

export interface SubjectAbsences {
  /** Lessons of the subject held for the student (enrolled, in their group, not cancelled). */
  heldLessons: number;
  heldMinutes: number;
  /** Lessons with some minutes that count as missed. */
  missedLessons: number;
  missedMinutes: number;
  /** Share of the held minutes missed (0..1); null without lessons held. */
  share: number | null;
  missed: MissedLesson[];
}

/**
 * The lessons of a subject the student missed. A lesson counts for the student while enrolled in
 * the class and when it was for the whole class or for one of their groups; a cancelled lesson
 * does not count. In a lesson the student is absent for all of it with an absence of the day or an
 * hourly absence in that hour; out of class for an activity of the school they are present;
 * otherwise a late entry costs the minutes before it and an early exit those after it (by clock
 * time when both the event's and the lesson's are known, else by hour: the lessons before the hour
 * of entry, from the hour of exit). The school's choice then decides how a lesson missed in part
 * counts. Ordered by date and hour.
 */
export function subjectAbsences(
  lessons: readonly SubjectLessonInput[],
  student: SubjectStudentInput,
  options: SubjectAbsenceOptions = DEFAULT_SUBJECT_ABSENCE_OPTIONS,
): SubjectAbsences {
  const groups = new Set(student.groups);
  const held = lessons
    .filter(
      (l) =>
        !l.cancelled &&
        (l.studyGroupId === null || groups.has(l.studyGroupId)) &&
        student.enrolments.some(
          (e) => e.startsOn <= l.date && (e.endsOn === null || l.date <= e.endsOn),
        ),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.slot - b.slot);

  const missed: MissedLesson[] = [];
  for (const lesson of held) {
    const day = student.days.get(lesson.date);
    if (!day) continue;
    const found = missedIn(lesson, day);
    if (!found) continue;
    const counted = countedMinutes(found.minutes, lesson.durationMinutes, options);
    if (counted <= 0) continue;
    missed.push({
      lessonId: lesson.id,
      date: lesson.date,
      slot: lesson.slot,
      durationMinutes: lesson.durationMinutes,
      missedMinutes: counted,
      actualMinutes: found.minutes,
      reason: found.event.kind,
      eventId: found.event.id,
    });
  }
  const heldMinutes = held.reduce((sum, l) => sum + l.durationMinutes, 0);
  const missedMinutes = missed.reduce((sum, m) => sum + m.missedMinutes, 0);
  return {
    heldLessons: held.length,
    heldMinutes,
    missedLessons: missed.length,
    missedMinutes,
    share: heldMinutes > 0 ? missedMinutes / heldMinutes : null,
    missed,
  };
}

/** The minutes of a lesson the student missed and the act that says so, or null. */
function missedIn(
  lesson: SubjectLessonInput,
  day: SubjectStudentDay,
): { minutes: number; event: SubjectDayEvent } | null {
  const whole = lesson.durationMinutes;
  const absence = day.events.find(
    (e) => e.kind === 'absence' || (e.kind === 'hourly_absence' && e.slot === lesson.slot),
  );
  if (absence) return { minutes: whole, event: absence };
  // Out of class for an activity of the school: present for the register.
  if (day.outOfClass.some((o) => o.fromSlot <= lesson.slot && lesson.slot <= o.toSlot)) return null;
  let best: { minutes: number; event: SubjectDayEvent } | null = null;
  let total = 0;
  for (const e of day.events) {
    if (e.kind !== 'late_entry' && e.kind !== 'early_exit') continue;
    const minutes = timedMinutes(e, lesson);
    if (minutes <= 0) continue;
    total += minutes;
    if (!best || minutes > best.minutes) best = { minutes, event: e };
  }
  return best ? { minutes: Math.min(whole, total), event: best.event } : null;
}

/** Minutes of the lesson lost by a late entry or an early exit. */
function timedMinutes(e: SubjectDayEvent, lesson: SubjectLessonInput): number {
  const d = lesson.durationMinutes;
  if (e.clock !== null && lesson.start !== null) {
    const lost = e.kind === 'late_entry' ? e.clock - lesson.start : lesson.start + d - e.clock;
    return Math.max(0, Math.min(d, lost));
  }
  if (e.slot === null) return 0;
  if (e.kind === 'late_entry') return lesson.slot < e.slot ? d : 0;
  return lesson.slot >= e.slot ? d : 0;
}

function countedMinutes(minutes: number, duration: number, options: SubjectAbsenceOptions): number {
  if (minutes >= duration) return duration;
  const from = options.wholeLessonFromMinutes;
  if (from === null) return minutes;
  if (minutes >= from) return duration;
  return options.shortCounts ? minutes : 0;
}
