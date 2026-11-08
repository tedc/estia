import { addDays } from './calendar';
import { can, rolesWith } from './permissions';
import type { EmploymentKind, Role, StaffAbsenceKind, StaffRequestKind } from './vocabulary';

/**
 * The personnel desk (sportello del personale): a member of staff asks for ferie, permits and
 * leaves, notifies an illness or the participation in a strike. A request is decided once by the
 * principal, the vicario or the DSGA, as the school chose (`StaffDeciderPolicy`); an illness notice and a strike are recorded
 * at once. The approval becomes a staff absence, so the hours left uncovered reach the cover
 * dashboard; a short permit also becomes minutes owed in the hour bank.
 */

/**
 * Limits of the CCNL scuola (2006-09 artt. 13, 15, 16, kept by the CCNL 2019-21; L. 104/1992,
 * art. 33): passed as parameters because they depend on the contract, the seniority and the
 * weekly hours of the person. To be checked.
 */
export interface StaffLeaveRules {
  /** Days of ferie in a school year (32, or 30 in the first three years of service). */
  holidayDaysPerYear: number;
  /** Days of permit for personal or family reasons in a school year (3). */
  personalDaysPerYear: number;
  /** Days of permit of L. 104/1992 in a calendar month (3). */
  law104DaysPerMonth: number;
  /** Minutes of one short permit (up to half the day's hours, at most two hours). */
  shortPermitMaxMinutes: number;
  /** Minutes of short permits in a school year (the weekly hours: 18 for a teacher). */
  shortPermitMinutesPerYear: number;
  /** Days of notice for ferie and short permits: they start at least this many days after today. */
  noticeDays: number;
  /**
   * Days of ferie a teacher may take on lesson days in a school year (CCNL 2006-09, art. 13,
   * c. 9: six, if colleagues can cover them without extra cost). The rest go in the holidays.
   */
  teacherHolidayLessonDays: number;
}

export const DEFAULT_STAFF_LEAVE_RULES: StaffLeaveRules = {
  holidayDaysPerYear: 32,
  personalDaysPerYear: 3,
  law104DaysPerMonth: 3,
  shortPermitMaxMinutes: 120,
  shortPermitMinutesPerYear: 18 * 60,
  noticeDays: 0,
  teacherHolidayLessonDays: 6,
};

/** The ATA personnel (administrative, technical, auxiliary). */
export const ATA_ROLES: readonly Role[] = [
  'secretary',
  'admin_assistant_students',
  'admin_assistant_staff',
  'technical_assistant',
  'school_assistant',
];

/** Who a request waits for: the principal, the DSGA, or the vicario on the principal's delegation. */
export type StaffRequestDeciderRole = 'principal' | 'dsga' | 'vice_principal';

/**
 * Who decides the requests of the personnel in this school: a choice of the school. The CCNL
 * 2006-09 (art. 13, c. 11) has the ferie of the ATA granted by the principal after hearing the
 * DSGA, and many schools leave the decision to the DSGA; the principal may delegate the teachers'
 * requests to the vicario (D.Lgs. 165/2001, art. 25, c. 5).
 */
export interface StaffDeciderPolicy {
  /** Who decides the requests of the ATA personnel. */
  ata: 'dsga' | 'principal';
  /** Who decides the requests of the teachers: the principal or the vicario (`deputy`). */
  teachers: 'principal' | 'deputy';
  /** The ATA roles whose requests pass through the DSGA, when `ata` is `dsga`. */
  dsgaRoles: readonly Role[];
  /**
   * Whether the principal is told too of a request delegated to the vicario (PERS-1): he can
   * still decide it, but many schools want the delegation to spare him the notice.
   */
  principalToldOfDelegated: boolean;
}

/** The register's starting point: the DSGA for every ATA role, the principal for the teachers. */
export const DEFAULT_STAFF_DECIDER_POLICY: StaffDeciderPolicy = {
  ata: 'dsga',
  teachers: 'principal',
  dsgaRoles: ATA_ROLES,
  principalToldOfDelegated: false,
};

export type StaffDeciderPolicyRefusal = 'not_an_ata_role';

/** Only ATA roles can pass through the DSGA. */
export function checkStaffDeciderPolicy(
  policy: StaffDeciderPolicy,
): { ok: true } | { ok: false; reason: StaffDeciderPolicyRefusal } {
  return policy.dsgaRoles.every((r) => ATA_ROLES.includes(r))
    ? { ok: true }
    : { ok: false, reason: 'not_an_ata_role' };
}

/**
 * Whose requests these are, for who decides them: the principal's (decided outside the school),
 * the DSGA's, the ATA personnel's or the teachers' (anyone else of the staff, the presidenza too).
 */
export type StaffApplicantGroup = 'principal' | 'dsga' | 'ata' | 'teachers';

export function staffApplicantGroup(roles: readonly Role[]): StaffApplicantGroup {
  if (roles.includes('principal')) return 'principal';
  if (roles.includes('dsga')) return 'dsga';
  const ata = roles.some((r) => ATA_ROLES.includes(r));
  const teaches = roles.some((r) => !ATA_ROLES.includes(r) && r !== 'guardian' && r !== 'student');
  return ata && !teaches ? 'ata' : 'teachers';
}

/**
 * Who decides the requests of a person with these roles, by the school's policy: for the ATA
 * personnel the DSGA (if one of their roles passes through the DSGA) or the principal; for the
 * teachers the principal or the vicario, who never decides his own; the principal for the DSGA.
 * `null` for the principal, whose absences are not decided inside the school.
 */
export function staffRequestDecider(
  roles: readonly Role[],
  policy: StaffDeciderPolicy,
): StaffRequestDeciderRole | null {
  const group = staffApplicantGroup(roles);
  if (group === 'principal') return null;
  if (group === 'dsga') return 'principal';
  if (group === 'ata')
    return policy.ata === 'dsga' && roles.some((r) => policy.dsgaRoles.includes(r))
      ? 'dsga'
      : 'principal';
  return policy.teachers === 'deputy' && !roles.includes('vice_principal')
    ? 'vice_principal'
    : 'principal';
}

/**
 * On what ground a person decides a request: `own` the power of their role (the DSGA, the
 * principal); `standing` the school's choice that the vicario decides the teachers (CONF-1, an
 * act of the principal in the parameters); `delegation` a dated delegation of the principal in
 * force (PERS-5), which also reaches the teachers' requests waiting for the principal. `null`:
 * not this person's decision. Whether the person is the applicant is checked apart.
 */
export const STAFF_DECISION_GROUNDS = ['own', 'standing', 'delegation'] as const;
export type StaffDecisionGround = (typeof STAFF_DECISION_GROUNDS)[number];

export function staffDecisionGround(
  request: { deciderRole: string; applicantGroup: StaffApplicantGroup },
  decider: { roles: readonly Role[]; delegated: boolean },
): StaffDecisionGround | null {
  const { deciderRole, applicantGroup } = request;
  if (deciderRole === 'dsga') return can(decider.roles, 'staff_requests.decide_ata') ? 'own' : null;
  if (deciderRole !== 'principal' && deciderRole !== 'vice_principal') return null;
  if (can(decider.roles, 'staff_requests.decide_teachers')) return 'own';
  if (decider.delegated && applicantGroup === 'teachers') return 'delegation';
  if (deciderRole === 'vice_principal' && decider.roles.includes('vice_principal'))
    return 'standing';
  return null;
}

/** The subject of the outgoing decision, which says when it is taken on the principal's delegation. */
export function staffDecisionSubjectOnDelegation(
  subject: string,
  delegationSignature: string | null,
) {
  return delegationSignature
    ? `${subject} (per delega del dirigente scolastico, prot. n. ${delegationSignature})`
    : `${subject} (per delega del dirigente scolastico)`;
}

/**
 * The roles whose holders are told a request is waiting for `deciderRole` (PERS-1): the DSGA, the
 * principal, or the vicario (and the principal too, if the school wants him told of the delegated
 * ones). The same people who may decide it, never the whole presidenza.
 */
export function staffRequestNotifiedRoles(
  deciderRole: StaffRequestDeciderRole,
  policy: Pick<StaffDeciderPolicy, 'principalToldOfDelegated'>,
): readonly Role[] {
  if (deciderRole === 'dsga') return rolesWith('staff_requests.decide_ata');
  if (deciderRole === 'principal') return rolesWith('staff_requests.decide_teachers');
  return policy.principalToldOfDelegated
    ? ['vice_principal', ...rolesWith('staff_requests.decide_teachers')]
    : ['vice_principal'];
}

/** An illness notice and a strike are communicated, not asked for: nobody approves them. */
export function needsApproval(kind: StaffRequestKind): boolean {
  return kind !== 'illness' && kind !== 'strike';
}

/**
 * A request of a certificate or a declaration (PERS-11) is not decided by the principal: the
 * office of the personnel answers it by issuing the document. It never becomes an absence.
 */
export function issuedByOffice(kind: StaffRequestKind): boolean {
  return kind === 'certificate';
}

/** The staff absence an approved (or recorded) request becomes. */
export function absenceKindOf(kind: StaffRequestKind): StaffAbsenceKind {
  switch (kind) {
    case 'illness':
      return 'illness';
    case 'strike':
      return 'strike';
    case 'short_permit':
      return 'short_permit';
    case 'union_permit':
      return 'union';
    case 'law_104_permit':
      return 'other';
    default:
      return 'leave';
  }
}

export interface StaffRequestDraft {
  kind: StaffRequestKind;
  startsOn: string;
  endsOn: string;
  fromSlot: number | null;
  toSlot: number | null;
  minutes: number | null;
}

/** A standing (pending or approved) request of the same person, for the limits. */
export interface EarlierRequest {
  kind: StaffRequestKind;
  startsOn: string;
  endsOn: string;
  minutes: number | null;
}

export type StaffRequestRefusal =
  | 'dates_out_of_order'
  | 'slots_invalid'
  | 'slots_required'
  | 'minutes_required'
  | 'minutes_not_allowed'
  | 'notice_too_short'
  | 'short_permit_too_long'
  | 'holiday_days_exceeded'
  | 'personal_days_exceeded'
  | 'law_104_days_exceeded'
  | 'short_permit_minutes_exceeded'
  | 'holiday_lesson_days_exceeded';

export type StaffRequestCheck = { ok: true } | { ok: false; reason: StaffRequestRefusal };

/** The school year (1 September – 31 August) a date falls in. */
export function schoolYearBounds(date: string): { from: string; to: string } {
  const year = Number(date.slice(0, 4));
  const start = date.slice(5) >= '09-01' ? year : year - 1;
  return { from: `${start}-09-01`, to: `${start + 1}-08-31` };
}

/** Working days (Monday to Saturday) of `startsOn`–`endsOn` within `from`–`to`. */
export function workingDaysIn(startsOn: string, endsOn: string, from: string, to: string): number {
  let count = 0;
  const first = startsOn > from ? startsOn : from;
  const last = endsOn < to ? endsOn : to;
  for (let day = first; day <= last; day = addDays(day, 1))
    if (new Date(`${day}T00:00:00Z`).getUTCDay() !== 0) count += 1;
  return count;
}

function monthBounds(date: string): { from: string; to: string } {
  const from = `${date.slice(0, 7)}-01`;
  const next = addDays(from, 32);
  return { from, to: addDays(`${next.slice(0, 7)}-01`, -1) };
}

/**
 * Checks a request against its own shape and the limits of the rules, counting the standing
 * requests of the same person. Illness and strikes are not limited here.
 */
export function checkStaffRequest(
  draft: StaffRequestDraft,
  earlier: readonly EarlierRequest[],
  today: string,
  rules: StaffLeaveRules = DEFAULT_STAFF_LEAVE_RULES,
  /** For a teacher: the school's lesson days, to limit ferie taken during lessons. */
  teacherLessonDays?: readonly string[],
): StaffRequestCheck {
  const refuse = (reason: StaffRequestRefusal): StaffRequestCheck => ({ ok: false, reason });
  if (draft.endsOn < draft.startsOn) return refuse('dates_out_of_order');
  const slots = draft.fromSlot !== null || draft.toSlot !== null;
  if (
    slots &&
    (draft.fromSlot === null ||
      draft.toSlot === null ||
      draft.fromSlot > draft.toSlot ||
      draft.startsOn !== draft.endsOn)
  )
    return refuse('slots_invalid');
  if (slots && issuedByOffice(draft.kind)) return refuse('slots_invalid');
  const short = draft.kind === 'short_permit';
  if (short && !slots) return refuse('slots_required');
  if (short && (draft.minutes === null || draft.minutes <= 0)) return refuse('minutes_required');
  if (!short && draft.minutes !== null) return refuse('minutes_not_allowed');
  if ((draft.kind === 'holiday' || short) && draft.startsOn < addDays(today, rules.noticeDays))
    return refuse('notice_too_short');

  const sameKind = earlier.filter((e) => e.kind === draft.kind);
  const year = schoolYearBounds(draft.startsOn);
  const daysInYear = (e: EarlierRequest | StaffRequestDraft) =>
    workingDaysIn(e.startsOn, e.endsOn, year.from, year.to);
  const usedDays = sameKind.reduce((sum, e) => sum + daysInYear(e), 0);
  if (draft.kind === 'holiday' && usedDays + daysInYear(draft) > rules.holidayDaysPerYear)
    return refuse('holiday_days_exceeded');
  if (draft.kind === 'personal_permit' && usedDays + daysInYear(draft) > rules.personalDaysPerYear)
    return refuse('personal_days_exceeded');
  if (draft.kind === 'holiday' && teacherLessonDays) {
    const lessons = new Set(teacherLessonDays.filter((d) => d >= year.from && d <= year.to));
    const onLessons = (e: EarlierRequest | StaffRequestDraft) => {
      let n = 0;
      for (let d = e.startsOn; d <= e.endsOn; d = addDays(d, 1)) if (lessons.has(d)) n += 1;
      return n;
    };
    const used = sameKind.reduce((sum, e) => sum + onLessons(e), 0);
    if (used + onLessons(draft) > rules.teacherHolidayLessonDays)
      return refuse('holiday_lesson_days_exceeded');
  }
  if (short && draft.minutes !== null) {
    if (draft.minutes > rules.shortPermitMaxMinutes) return refuse('short_permit_too_long');
    const used = sameKind
      .filter((e) => e.startsOn >= year.from && e.startsOn <= year.to)
      .reduce((sum, e) => sum + (e.minutes ?? 0), 0);
    if (used + draft.minutes > rules.shortPermitMinutesPerYear)
      return refuse('short_permit_minutes_exceeded');
  }
  if (draft.kind === 'law_104_permit') {
    for (let month = monthBounds(draft.startsOn); month.from <= draft.endsOn; ) {
      const inMonth = (e: EarlierRequest | StaffRequestDraft) =>
        workingDaysIn(e.startsOn, e.endsOn, month.from, month.to);
      const used = sameKind.reduce((sum, e) => sum + inMonth(e), 0);
      if (used + inMonth(draft) > rules.law104DaysPerMonth) return refuse('law_104_days_exceeded');
      month = monthBounds(addDays(month.to, 1));
    }
  }
  return { ok: true };
}

const italian = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;

/**
 * The subject of the protocol entry of a request: the same words for every kind, «Istanza del
 * personale dal 05/11/2026 al 06/11/2026». The protocol is read by the whole office: a
 * subject that told an illness or a strike from a holiday would tell it to them all. The kind
 * stays in the request, read by who decides.
 */
export function staffRequestSubject(_kind: StaffRequestKind, startsOn: string, endsOn: string) {
  const days =
    startsOn === endsOn
      ? `del ${italian(startsOn)}`
      : `dal ${italian(startsOn)} al ${italian(endsOn)}`;
  return `Istanza del personale ${days}`;
}

/** The subject of the outgoing entry of the decision. */
export function staffDecisionSubject(approved: boolean, requestSignature: string): string {
  return `${approved ? 'Accoglimento' : 'Rigetto'} della domanda prot. n. ${requestSignature}`;
}

/** The titolario class the requests are filed in: «VII.4 Assenze» of the default titolario. */
export const STAFF_REQUEST_CLASS_CODE = 'VII.4';

/** What a person's contract says about their leave (staff_contracts). */
export interface StaffContract {
  /** First day of service in the school system (for the first three years). */
  serviceStartOn: string | null;
  /** Weekly hours of service in minutes (18 hours = 1080 for a teacher); null = full time. */
  weeklyMinutes: number | null;
  /** Share of a full time (1 = full time, 0.5 = half): part-time days of ferie are proportional. */
  partTimeRatio: number;
  /** The kind of contract (PERS-8), for the illness rules of PERS-12; null when not recorded. */
  employmentKind?: EmploymentKind | null;
}

/** Ferie in the first three years of service (CCNL scuola 2007, art. 13, c. 2: 30 days). */
export const FIRST_YEARS_HOLIDAY_DAYS = 30;

/**
 * The limits of one person: the school's rules adjusted by seniority (30 days of ferie in the
 * first three years of service), part time (ferie in proportion) and weekly hours (short permits
 * up to the weekly hours in a year). «Da verificare» with the CCNL in force.
 */
export function personalLeaveRules(
  base: StaffLeaveRules,
  contract: StaffContract | null,
  on: string,
): StaffLeaveRules {
  if (!contract) return base;
  const yearStart = schoolYearBounds(on).from;
  const firstYears =
    contract.serviceStartOn !== null && yearsBetween(contract.serviceStartOn, yearStart) < 3;
  const holiday = Math.min(
    base.holidayDaysPerYear,
    firstYears ? FIRST_YEARS_HOLIDAY_DAYS : base.holidayDaysPerYear,
  );
  return {
    ...base,
    holidayDaysPerYear: Math.round(holiday * contract.partTimeRatio),
    shortPermitMinutesPerYear: contract.weeklyMinutes ?? base.shortPermitMinutesPerYear,
  };
}

/** Days and minutes still available in the school year of `on`, after the standing requests. */
export function leaveBalance(
  rules: StaffLeaveRules,
  earlier: readonly EarlierRequest[],
  on: string,
): { holidayDays: number; personalDays: number; shortPermitMinutes: number } {
  const year = schoolYearBounds(on);
  const days = (kind: StaffRequestKind) =>
    earlier
      .filter((e) => e.kind === kind)
      .reduce((sum, e) => sum + workingDaysIn(e.startsOn, e.endsOn, year.from, year.to), 0);
  const minutes = earlier
    .filter((e) => e.kind === 'short_permit' && e.startsOn >= year.from && e.startsOn <= year.to)
    .reduce((sum, e) => sum + (e.minutes ?? 0), 0);
  return {
    holidayDays: Math.max(0, rules.holidayDaysPerYear - days('holiday')),
    personalDays: Math.max(0, rules.personalDaysPerYear - days('personal_permit')),
    shortPermitMinutes: Math.max(0, rules.shortPermitMinutesPerYear - minutes),
  };
}

function yearsBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
  return ty - fy - (tm < fm || (tm === fm && td < fd) ? 1 : 0);
}
