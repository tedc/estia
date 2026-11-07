import type { Presence } from './presence';
import type { AvailabilityKind } from './vocabulary';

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
  /** What that hour at disposal is for; plain disposal when not given. */
  availableKind?: AvailabilityKind | null;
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
  /** The hour at disposal is potenziamento, a project or the «D» of a support teacher. */
  | 'enhancement'
  | 'project'
  | 'support_disposal'
  /** Teaches in more than one plesso and has no lesson next to the hour: check where they are. */
  | 'check_campus';

/**
 * Among hours at disposal, which to take first (SUB-4, from the school's own tool): the «D» of a
 * support teacher, then a plain hour at disposal, then potenziamento, then a project hour, which
 * stops an activity. To be confirmed with a principal.
 */
const AVAILABILITY_ORDER: Record<AvailabilityKind, number> = {
  support_disposal: 0,
  disposal: 1,
  enhancement: 2,
  project: 3,
};
const availabilityRank = (c: CoverCandidate) =>
  c.available ? AVAILABILITY_ORDER[c.availableKind ?? 'disposal'] : 4;

/** Freed by their own class away, or by their followed students all away. */
const freedHour = (c: CoverCandidate) => Boolean(c.freed) || Boolean(c.followedStudentAbsent);

/**
 * A substitution that costs no extra hour: at disposal, freed, recovering owed minutes, or a
 * support teacher already in that class.
 */
const noExtraCost = (c: CoverCandidate) =>
  c.available || freedHour(c) || c.owedMinutes > 0 || Boolean(c.supportInClass);

/**
 * Best first. When the absent teacher is a support teacher, the other support teachers come before
 * everyone. A change of plesso next to the hour goes last. Then who costs no extra hour (at
 * disposal, freed by their own class away or by their followed students away, owing minutes, a
 * support teacher in that class) before who would do an «ora eccedente»; among them the support
 * teacher in the class last, since the student would lose the support. Within each group: who
 * teaches in that class, then in the same section, then who is at disposal, freed or owes most,
 * then who is already at school, then who covered least this month. Only teachers free in that
 * hour are passed in.
 */
export function rankCandidates<T extends CoverCandidate>(
  candidates: readonly T[],
  context: CoverContext = {},
): T[] {
  const flag = (v: boolean | undefined) => Number(Boolean(v));
  const support = (c: CoverCandidate) => context.absentIsSupport === true && c.supportTeacher;
  return [...candidates].sort(
    (a, b) =>
      flag(support(b)) - flag(support(a)) ||
      flag(a.campusChange) - flag(b.campusChange) ||
      Number(noExtraCost(b)) - Number(noExtraCost(a)) ||
      flag(a.supportInClass) - flag(b.supportInClass) ||
      flag(b.teachesClass) - flag(a.teachesClass) ||
      flag(b.sameSection) - flag(a.sameSection) ||
      availabilityRank(a) - availabilityRank(b) ||
      Number(freedHour(b)) - Number(freedHour(a)) ||
      Math.max(0, b.owedMinutes) - Math.max(0, a.owedMinutes) ||
      flag(b.atSchool) - flag(a.atSchool) ||
      a.substitutionsThisMonth - b.substitutionsThisMonth ||
      a.teacherId.localeCompare(b.teacherId),
  );
}

/**
 * The reasons behind a candidate's place, to show next to the name. Never who the followed student
 * is, nor why: only that they are away.
 */
export function coverReasons(c: CoverCandidate, context: CoverContext = {}): CoverReason[] {
  const reasons: CoverReason[] = [];
  if (context.absentIsSupport && c.supportTeacher && !c.supportInClass)
    reasons.push('support_teacher');
  if (c.available) {
    reasons.push('available');
    if (c.availableKind && c.availableKind !== 'disposal') reasons.push(c.availableKind);
  }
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
