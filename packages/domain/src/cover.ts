import { substituteMayRecord } from './lessons';
import type { Presence } from './presence';
import {
  ANTICIPATION_SIGNATURES,
  type AnticipationSignature,
  COVER_CRITERIA,
  type CoverCriterion,
} from './vocabulary';

/**
 * Staff absences and cover (ore scoperte, supplenze): which hours of an absent teacher are left
 * without anyone, and who can take them, best first.
 */

export interface StaffAbsenceDraft {
  startsOn: string;
  endsOn: string;
  /** Only for one day: the hours of absence. `null` = the whole day. */
  fromSlot: number | null;
  toSlot: number | null;
}

export type StaffAbsenceCheck =
  | { ok: true }
  | { ok: false; reason: 'dates_out_of_order' | 'slots_invalid' };

export function checkStaffAbsence(draft: StaffAbsenceDraft): StaffAbsenceCheck {
  if (draft.endsOn < draft.startsOn) return { ok: false, reason: 'dates_out_of_order' };
  const slots = draft.fromSlot !== null || draft.toSlot !== null;
  if (
    slots &&
    (draft.fromSlot === null ||
      draft.toSlot === null ||
      draft.fromSlot > draft.toSlot ||
      draft.startsOn !== draft.endsOn)
  )
    return { ok: false, reason: 'slots_invalid' };
  return { ok: true };
}

/** Whether an absence takes this hour of this day. */
export function absenceCovers(absence: StaffAbsenceDraft, date: string, slot: number): boolean {
  if (date < absence.startsOn || date > absence.endsOn) return false;
  if (absence.fromSlot === null || absence.toSlot === null) return true;
  return slot >= absence.fromSlot && slot <= absence.toSlot;
}

export interface CoverCandidate {
  teacherId: string;
  /** The hour is one of their «ore a disposizione». */
  available: boolean;
  /**
   * Where the type of that hour at disposal stands in the school's own order of types (0 first):
   * the school names its types (potenziamento, progetto, «D» del sostegno, …) and orders them.
   * `null`: an hour at disposal with no type, after every typed one.
   */
  availableRank?: number | null;
  /** Minutes they owe in the hour bank (positive = to recover). */
  owedMinutes: number;
  /** Substitutions already done this month, to spread the load. */
  substitutionsThisMonth: number;
  /** Their own class is away in that hour (stage, trip, closed): the hour is freed. */
  freed?: boolean;
  /** They teach in the class to cover: the lesson goes on with someone the class knows. */
  teachesClass?: boolean;
  /** They teach in another class of the same section (corso). */
  sameSection?: boolean;
  /** At school before the hour, or teaching right after it: no need to call them in. */
  atSchool?: boolean;
  /** The hour before or after is in another plesso: they would have to move between sites. */
  campusChange?: boolean;
  /** Teaches in more than one plesso and has no lesson next to the hour: where are they? */
  checkCampus?: boolean;
  /** Holds a support post (sostegno) this year. */
  supportTeacher?: boolean;
  /**
   * A support teacher in co-presence in the class to cover, there for a student: taking them
   * leaves the student without support, so they come after every other choice that costs nothing.
   */
  supportInClass?: boolean;
  /**
   * A support teacher whose followed students (with a PEI) in the class they are in that hour are
   * all away: free, at no cost.
   */
  followedStudentAbsent?: boolean;
}

/** How the ranking reads the hour to cover. */
export interface CoverContext {
  /** The absent teacher holds a support post in that class: other support teachers come first. */
  absentIsSupport?: boolean;
}

/** Why a candidate is proposed, in ranking order, for the person who chooses. */
export type CoverReason =
  | 'available'
  | 'freed'
  | 'owes_hours'
  | 'teaches_class'
  | 'same_section'
  | 'at_school'
  | 'extra_hour'
  | 'campus_change'
  | 'support_teacher'
  | 'support_in_class'
  | 'followed_student_absent'
  /**
   * No longer given (8/11): what the hour at disposal is for is now the school's own type, by
   * name. Kept so that clients reading old answers do not break.
   */
  | 'enhancement'
  | 'project'
  | 'support_disposal'
  /** Teaches in more than one plesso and has no lesson next to the hour: check where they are. */
  | 'check_campus';

/** Freed by their own class away, or by their followed students all away. */
const freedHour = (c: CoverCandidate) => Boolean(c.freed) || Boolean(c.followedStudentAbsent);

/**
 * A substitution that costs no extra hour: at disposal, freed, recovering owed minutes, or a
 * support teacher already in that class.
 */
const noExtraCost = (c: CoverCandidate) =>
  c.available || freedHour(c) || c.owedMinutes > 0 || Boolean(c.supportInClass);

const flag = (v: boolean | undefined) => Number(Boolean(v));
/** Typed hours at disposal by the school's order, then untyped ones, then who is not at disposal. */
const availabilityRank = (c: CoverCandidate) =>
  c.available ? (c.availableRank ?? Number.MAX_SAFE_INTEGER - 1) : Number.MAX_SAFE_INTEGER;

type Compare = (a: CoverCandidate, b: CoverCandidate, context: CoverContext) => number;

/**
 * What each criterion of the ranking compares; negative = `a` first. The school chooses which
 * criteria to use and in which order (`DEFAULT_COVER_CRITERIA` is only a suggestion).
 */
const COMPARE: Record<CoverCriterion, Compare> = {
  support_for_support: (a, b, ctx) =>
    ctx.absentIsSupport === true ? flag(b.supportTeacher) - flag(a.supportTeacher) : 0,
  same_campus: (a, b) => flag(a.campusChange) - flag(b.campusChange),
  no_extra_cost: (a, b) => Number(noExtraCost(b)) - Number(noExtraCost(a)),
  support_stays_in_class: (a, b) => flag(a.supportInClass) - flag(b.supportInClass),
  teaches_class: (a, b) => flag(b.teachesClass) - flag(a.teachesClass),
  same_section: (a, b) => flag(b.sameSection) - flag(a.sameSection),
  availability_type: (a, b) => availabilityRank(a) - availabilityRank(b),
  freed: (a, b) => Number(freedHour(b)) - Number(freedHour(a)),
  owes_hours: (a, b) => Math.max(0, b.owedMinutes) - Math.max(0, a.owedMinutes),
  at_school: (a, b) => flag(b.atSchool) - flag(a.atSchool),
  fewest_substitutions: (a, b) => a.substitutionsThisMonth - b.substitutionsThisMonth,
};

/**
 * A suggested order, the one of the school's own tool this register started from: when the absent
 * teacher is a support teacher the other support teachers first; a change of plesso next to the
 * hour last; then who costs no extra hour before who would do an «ora eccedente», the support
 * teacher in the class last among them; then who teaches in that class, in the same section, the
 * hours at disposal by the school's order of types, the freed hours, who owes most, who is already
 * at school, who covered least this month. Every school changes it in its cover settings.
 */
export const DEFAULT_COVER_CRITERIA: readonly CoverCriterion[] = COVER_CRITERIA;

export type CoverCriteriaCheck =
  | { ok: true; criteria: CoverCriterion[] }
  | { ok: false; reason: 'unknown_criterion' | 'repeated_criterion' };

/** A school's order of criteria: known ones, each once. Leaving one out turns it off. */
export function checkCoverCriteria(criteria: readonly string[]): CoverCriteriaCheck {
  const known = new Set<string>(COVER_CRITERIA);
  if (criteria.some((c) => !known.has(c))) return { ok: false, reason: 'unknown_criterion' };
  if (new Set(criteria).size !== criteria.length)
    return { ok: false, reason: 'repeated_criterion' };
  return { ok: true, criteria: criteria as CoverCriterion[] };
}

/**
 * Best first, by the school's criteria in the school's order; the first criterion that tells two
 * candidates apart decides. A criterion left out does not count. Equal on everything: by id, so
 * the list never shuffles. Only teachers free in that hour are passed in.
 */
export function rankCandidates<T extends CoverCandidate>(
  candidates: readonly T[],
  context: CoverContext = {},
  criteria: readonly CoverCriterion[] = DEFAULT_COVER_CRITERIA,
): T[] {
  const compares = criteria.map((c) => COMPARE[c]);
  return [...candidates].sort((a, b) => {
    for (const compare of compares) {
      const d = compare(a, b, context);
      if (d !== 0) return d;
    }
    return a.teacherId.localeCompare(b.teacherId);
  });
}

/**
 * The reasons behind a candidate's place, to show next to the name. Never who the followed student
 * is, nor why: only that they are away.
 */
export function coverReasons(c: CoverCandidate, context: CoverContext = {}): CoverReason[] {
  const reasons: CoverReason[] = [];
  if (context.absentIsSupport && c.supportTeacher && !c.supportInClass)
    reasons.push('support_teacher');
  // What the hour at disposal is for is the school's own type, shown by name next to this.
  if (c.available) reasons.push('available');
  if (c.freed) reasons.push('freed');
  else if (c.followedStudentAbsent) reasons.push('followed_student_absent');
  if (c.owedMinutes > 0) reasons.push('owes_hours');
  if (c.supportInClass) reasons.push('support_in_class');
  if (!noExtraCost(c)) reasons.push('extra_hour');
  // A support teacher in the class: «insegna nella classe» would say it twice.
  if (c.teachesClass && !c.supportInClass) reasons.push('teaches_class');
  else if (c.sameSection && !c.supportInClass) reasons.push('same_section');
  if (c.atSchool) reasons.push('at_school');
  if (c.campusChange) reasons.push('campus_change');
  if (c.checkCampus) reasons.push('check_campus');
  return reasons;
}

/**
 * For each hour still to cover, whether it is contested: in the same slot the hours still to
 * cover outnumber the distinct teachers proposed for them, so not all of them can be covered and
 * choosing one takes a teacher from another. An hour with no candidate at all is not contested:
 * it is simply uncovered. Same order as `hours`.
 */
export function contestedHours(
  hours: readonly { slot: number; candidates: readonly { teacherId: string }[] }[],
): boolean[] {
  const bySlot = new Map<number, { count: number; teachers: Set<string> }>();
  for (const h of hours) {
    const group = bySlot.get(h.slot) ?? { count: 0, teachers: new Set<string>() };
    group.count += 1;
    for (const c of h.candidates) group.teachers.add(c.teacherId);
    bySlot.set(h.slot, group);
  }
  return hours.map((h) => {
    const group = bySlot.get(h.slot);
    return h.candidates.length > 0 && group !== undefined && group.count > group.teachers.size;
  });
}

/**
 * What else, besides a substitute, the school lets the cover dashboard offer for an hour (SUB-6):
 * an anticipation (the teacher of the class's last hour does it now, the class leaves an hour
 * earlier), a late entry of the class or its early exit; and whether the families (and the
 * students) of the class are told through the register, with a read receipt (also when a change
 * is taken back, SUB-8); and how who anticipates signs the hour (SUB-8). Every school decides;
 * `DEFAULT_COVER_OPTIONS` is the behaviour of the school's own tool this register started from.
 */
export interface CoverOptions {
  anticipations: boolean;
  lateEntries: boolean;
  earlyExits: boolean;
  notifyFamilies: boolean;
  anticipationSignature: AnticipationSignature;
}

export const DEFAULT_COVER_OPTIONS: Readonly<CoverOptions> = {
  anticipations: true,
  lateEntries: true,
  earlyExits: true,
  notifyFamilies: true,
  anticipationSignature: 'own_subject',
};

/** A stored choice of signature the register no longer knows reads as the starting value. */
export function knownAnticipationSignature(stored: string): AnticipationSignature {
  return (ANTICIPATION_SIGNATURES as readonly string[]).includes(stored)
    ? (stored as AnticipationSignature)
    : DEFAULT_COVER_OPTIONS.anticipationSignature;
}

export type AnticipationSigningCheck =
  | { ok: true; as: AnticipationSignature }
  | { ok: false; reason: 'anticipation_own_subject' | 'substitution_subject_mismatch' };

/**
 * How who anticipates may sign, in the hour they do now, a lesson of `subjectId` (SUB-8). With
 * `own_subject` (the starting value) they sign their own subject in the class, in their own role,
 * not as a substitute: they are doing their own lesson, an hour earlier. With `substitute` they
 * sign as the substitute of the absent teacher: the absent teacher's subject or one of their own
 * (as any substitute, `substituteMayRecord`).
 */
export function anticipationSigning(
  choice: AnticipationSignature,
  posts: {
    /** The subject of the absent teacher's post, in the hour to cover. */
    absentSubjectId: string;
    /** The subjects of who anticipates in this class. */
    classSubjectIds: readonly string[];
    /** All the subjects of who anticipates, in any class. */
    ownSubjectIds: readonly string[];
  },
  subjectId: string,
): AnticipationSigningCheck {
  if (choice === 'own_subject')
    return posts.classSubjectIds.includes(subjectId)
      ? { ok: true, as: 'own_subject' }
      : { ok: false, reason: 'anticipation_own_subject' };
  return substituteMayRecord(posts.absentSubjectId, posts.ownSubjectIds, subjectId)
    ? { ok: true, as: 'substitute' }
    : { ok: false, reason: 'substitution_subject_mismatch' };
}

/** A lesson of a class on a day, as the cover dashboard reads it to move the class's hours. */
export interface ClassDayLesson {
  slot: number;
  teacherId: string;
  teachingId: string;
  /** A support post (sostegno): it follows a student, it does not move the class's hours. */
  support: boolean;
  /** The class is not there in that hour: it enters later, left earlier, is on a trip, … */
  away: boolean;
}

/**
 * Whether an hour to cover can be solved without a substitute by moving the class: a late entry
 * when no lesson of the class comes before it (the first hour, or the hours before already away),
 * an early exit when none comes after it (the last hour). Each only if the school allows it.
 */
export function classDayChanges(
  slot: number,
  lessons: readonly ClassDayLesson[],
  options: Pick<CoverOptions, 'lateEntries' | 'earlyExits'> = DEFAULT_COVER_OPTIONS,
): { lateEntry: boolean; earlyExit: boolean } {
  const present = lessons.filter((l) => !l.away);
  return {
    lateEntry: options.lateEntries && !present.some((l) => l.slot < slot),
    earlyExit: options.earlyExits && !present.some((l) => l.slot > slot),
  };
}

/** A teacher who can anticipate: does now, in the hour to cover, their lesson of `movedSlot`. */
export interface Anticipation {
  teacherId: string;
  /** Their own teaching post in the class, in the hour that moves. */
  teachingId: string;
  /** The class's last hour of lesson that day: the class leaves before it. */
  movedSlot: number;
}

/**
 * Who can anticipate an hour to cover: who teaches the class's last hour of lesson that day
 * (after `slot`; not a support post) and is free in `slot` (`freeIn`: no lesson of their own, an
 * hour at disposal, …). After an anticipation that last hour is away, so the next call proposes
 * who has the new last hour. Never when the school does not allow anticipations.
 */
export function anticipations(
  slot: number,
  lessons: readonly ClassDayLesson[],
  freeIn: (teacherId: string) => boolean,
  options: Pick<CoverOptions, 'anticipations'> = DEFAULT_COVER_OPTIONS,
): Anticipation[] {
  if (!options.anticipations) return [];
  const present = lessons.filter((l) => !l.away);
  if (present.length === 0) return [];
  const last = Math.max(...present.map((l) => l.slot));
  if (last <= slot) return [];
  const seen = new Set<string>();
  const result: Anticipation[] = [];
  for (const l of present) {
    if (l.slot !== last || l.support || seen.has(l.teacherId) || !freeIn(l.teacherId)) continue;
    seen.add(l.teacherId);
    result.push({ teacherId: l.teacherId, teachingId: l.teachingId, movedSlot: last });
  }
  return result.sort((a, b) => a.teacherId.localeCompare(b.teacherId));
}

/**
 * The hour the class enters at after a late entry (the first lesson still there), or leaves after
 * following an early exit (the last one still there; 0 when none is left). `lessons` already mark
 * the moved hours as away.
 */
export function classChangeSlot(
  kind: 'late_entry' | 'early_exit',
  lessons: readonly Pick<ClassDayLesson, 'slot' | 'away'>[],
): number {
  const present = lessons.filter((l) => !l.away).map((l) => l.slot);
  if (kind === 'late_entry') return present.length ? Math.min(...present) : 0;
  return present.length ? Math.max(...present) : 0;
}

/**
 * The hour the class enters at, or leaves after, given the hours it is away for its standing late
 * entries (or early exits) of the day (SUB-8): written from the list of the class's annotations
 * as well as from the cover dashboard, with any span of hours. With the class's hours of the
 * day in the timetable, by those (`classChangeSlot`); without, by the hours away alone. 0 when
 * the class has no lesson left.
 */
export function classChangeHour(
  kind: 'late_entry' | 'early_exit',
  spans: readonly { fromSlot: number; toSlot: number }[],
  timetableSlots: readonly number[] = [],
): number {
  const away = (slot: number) => spans.some((s) => s.fromSlot <= slot && slot <= s.toSlot);
  if (timetableSlots.length > 0)
    return classChangeSlot(
      kind,
      [...new Set(timetableSlots)].map((slot) => ({ slot, away: away(slot) })),
    );
  if (spans.length === 0) return 0;
  if (kind === 'late_entry') {
    const at = Math.max(...spans.map((s) => s.toSlot)) + 1;
    return at > 12 ? 0 : at;
  }
  return Math.max(0, Math.min(...spans.map((s) => s.fromSlot)) - 1);
}

/**
 * What the register tells the families and the students of a class when the last late entry (or
 * early exit) of the day is taken back (SUB-8): the class keeps its timetable. Like the notice
 * itself, never which teacher nor why.
 */
export function classChangeCancelledNotice(change: {
  kind: 'late_entry' | 'early_exit';
  className: string;
  date: string;
}): { title: string; body: string } {
  const day = `${change.date.slice(8, 10)}/${change.date.slice(5, 7)}/${change.date.slice(0, 4)}`;
  if (change.kind === 'late_entry')
    return {
      title: `Annullata l’entrata posticipata della ${change.className} il ${day}`,
      body: `L’entrata posticipata della classe ${change.className} del ${day} è annullata: la classe entra secondo l’orario. Si chiede di prendere visione.`,
    };
  return {
    title: `Annullata l’uscita anticipata della ${change.className} il ${day}`,
    body: `L’uscita anticipata della classe ${change.className} del ${day} è annullata: la classe esce secondo l’orario. Si chiede di prendere visione.`,
  };
}

/**
 * What the register tells the families and the students of a class when the presidenza decides
 * that morning that the class enters later or leaves earlier (SUB-6). Never which teacher is
 * absent, nor why: only the class, the day and the hour.
 */
export function classChangeNotice(change: {
  kind: 'late_entry' | 'early_exit';
  className: string;
  date: string;
  /** From `classChangeSlot`: the hour of entry, or the last hour before leaving. */
  atSlot: number;
}): { title: string; body: string } {
  const day = `${change.date.slice(8, 10)}/${change.date.slice(5, 7)}/${change.date.slice(0, 4)}`;
  if (change.kind === 'late_entry')
    return {
      title: `Entrata posticipata della ${change.className} il ${day}`,
      body:
        change.atSlot > 0
          ? `Il ${day} la classe ${change.className} entra alla ${change.atSlot}ª ora, per l’assenza di un docente. Si chiede di prendere visione.`
          : `Il ${day} la classe ${change.className} non ha lezione, per l’assenza di un docente. Si chiede di prendere visione.`,
    };
  return {
    title: `Uscita anticipata della ${change.className} il ${day}`,
    body:
      change.atSlot > 0
        ? `Il ${day} la classe ${change.className} esce al termine della ${change.atSlot}ª ora, per l’assenza di un docente. Si chiede di prendere visione.`
        : `Il ${day} la classe ${change.className} non ha lezione, per l’assenza di un docente. Si chiede di prendere visione.`,
  };
}

/**
 * The followed students (with a PEI) of a class are all away in that hour: absent, suspended, not
 * yet entered or already gone out. Out of class or away for religion they are still at school with
 * the class's activities, so the support teacher is not free. No followed students: not free.
 */
export function followedStudentsAway(presences: readonly Presence[]): boolean {
  const away = new Set<Presence['status']>(['absent', 'suspended', 'not_yet_entered', 'exited']);
  return presences.length > 0 && presences.every((p) => away.has(p.status));
}

/** Balance of the hour bank: owed minutes minus recovered, corrections as signed. */
export function hourBankBalance(
  entries: readonly { kind: 'owed' | 'recovered' | 'adjustment'; minutes: number }[],
): number {
  return entries.reduce(
    (sum, e) =>
      sum + (e.kind === 'owed' ? e.minutes : e.kind === 'recovered' ? -e.minutes : e.minutes),
    0,
  );
}

/** Months within which owed minutes are recovered (CCNL scuola 2007, art. 16; «Da verificare»). */
export const RECOVERY_MONTHS = 2;

/** The same day `months` later (the last day of the month when it has fewer days). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
}

export interface OwedMinutes {
  /** The day of the short permit the minutes are owed for. */
  date: string;
  /** Minutes still to recover from it. */
  remaining: number;
  /** The last day to recover them. */
  dueBy: string;
  /** Past `dueBy` and not recovered. */
  expired: boolean;
}

/**
 * The owed minutes still open, oldest first: recoveries (and positive adjustments the other way)
 * pay the oldest debt first. Each debt is due within `months` of its day; after that it is
 * expired, and the school decides (a deduction from the pay, by the CCNL). Recoveries are counted
 * in the order of their day.
 */
export function openOwedMinutes(
  entries: readonly { date: string; kind: 'owed' | 'recovered' | 'adjustment'; minutes: number }[],
  today: string,
  months: number = RECOVERY_MONTHS,
): OwedMinutes[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const open: { date: string; remaining: number }[] = [];
  let credit = 0;
  for (const e of sorted) {
    const owed =
      e.kind === 'owed' ? e.minutes : e.kind === 'adjustment' && e.minutes > 0 ? e.minutes : 0;
    let paid =
      e.kind === 'recovered'
        ? e.minutes
        : e.kind === 'adjustment' && e.minutes < 0
          ? -e.minutes
          : 0;
    if (owed > 0) {
      const used = Math.min(credit, owed);
      credit -= used;
      if (owed - used > 0) open.push({ date: e.date, remaining: owed - used });
    }
    while (paid > 0 && open.length > 0) {
      const first = open[0] as { date: string; remaining: number };
      const used = Math.min(paid, first.remaining);
      first.remaining -= used;
      paid -= used;
      if (first.remaining === 0) open.shift();
    }
    credit += paid;
  }
  return open.map((o) => {
    const dueBy = addMonths(o.date, months);
    return { date: o.date, remaining: o.remaining, dueBy, expired: today > dueBy };
  });
}
