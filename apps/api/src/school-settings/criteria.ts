import type {
  CoverSettings,
  DeliberationSettings,
  GradeScaleSettings,
  HoursSettings,
  OrganisationSettings,
  RiskSettings,
  ScrutinyMinutesSettings,
  ScrutinySettings,
  StaffLeaveSettings,
  TextbookCapsSettings,
  TripSettings,
} from '@registro/contracts';
import { schools, type TenantTransaction } from '@registro/db';
import {
  type BodyKind,
  type CoverCriterion,
  checkCoverCriteria,
  checkMinutesTemplate,
  DEFAULT_COVER_CRITERIA,
  DEFAULT_HOURS_REQUIREMENTS,
  DEFAULT_MINUTES_LABELS,
  DEFAULT_MINUTES_TEMPLATE,
  DEFAULT_QUORUM_RULES,
  DEFAULT_RISK_THRESHOLDS,
  DEFAULT_STAFF_LEAVE_RULES,
  DEFAULT_TIE_RULE,
  type HoursRequirement,
  MINUTES_PLACEHOLDERS,
  type MinutesLabels,
  type QuorumRule,
  type RiskThresholds,
  type StaffLeaveRules,
  type TieRule,
} from '@registro/domain';
import { badRequest } from '../common/api-errors';

type School = typeof schools.$inferSelect;
type SchoolUpdate = Partial<typeof schools.$inferInsert>;

/**
 * A group of criteria of the school: how it reads from the `schools` row and how it is written.
 * Every group is read by the staff and changed by the presidenza (`school-settings.service.ts`).
 */
export interface CriteriaGroup<T> {
  action: string;
  read: (school: School) => T;
  write: (input: T) => SchoolUpdate;
  /** A rule of the domain the input must meet beyond its schema: throws an API error. */
  check?: (input: T) => void;
}

export const SCRUTINY: CriteriaGroup<ScrutinySettings> = {
  action: 'school.scrutiny_settings',
  read: (s) => ({
    gradeProposalThreshold: Number(s.gradeProposalThreshold),
    maxDebtSubjects: s.maxDebtSubjects,
  }),
  write: (i) => ({
    gradeProposalThreshold: i.gradeProposalThreshold.toFixed(2),
    maxDebtSubjects: i.maxDebtSubjects,
  }),
};

export const ORGANISATION: CriteriaGroup<OrganisationSettings> = {
  action: 'school.organisation_settings',
  read: (s) => ({
    convocationNoticeDays: s.convocationNoticeDays,
    studentsPerCompanion: s.studentsPerCompanion,
  }),
  write: (i) => ({
    convocationNoticeDays: i.convocationNoticeDays,
    studentsPerCompanion: i.studentsPerCompanion,
  }),
};

export const RISK: CriteriaGroup<RiskSettings> = {
  action: 'school.risk_settings',
  read: (s) => ({
    absenceShare: Number(s.riskAbsenceShare),
    gradeDrop: Number(s.riskGradeDrop),
    disciplinaryNotes: s.riskDisciplinaryNotes,
    insufficientSubjects: s.riskInsufficientSubjects,
  }),
  write: (i) => ({
    riskAbsenceShare: i.absenceShare.toFixed(2),
    riskGradeDrop: i.gradeDrop.toFixed(1),
    riskDisciplinaryNotes: i.disciplinaryNotes,
    riskInsufficientSubjects: i.insufficientSubjects,
  }),
};

export const HOURS: CriteriaGroup<HoursSettings> = {
  action: 'school.hours_settings',
  read: (s) => ({
    civicEducationHours: Math.round(s.civicEducationMinutes / 60),
    orientationHours: Math.round(s.orientationMinutes / 60),
  }),
  write: (i) => ({
    civicEducationMinutes: i.civicEducationHours * 60,
    orientationMinutes: i.orientationHours * 60,
  }),
};

export const GRADE_SCALE: CriteriaGroup<GradeScaleSettings> = {
  action: 'school.grade_scale_settings',
  read: (s) => ({ plusValue: Number(s.gradePlusValue), minusValue: Number(s.gradeMinusValue) }),
  write: (i) => ({
    gradePlusValue: i.plusValue.toFixed(2),
    gradeMinusValue: i.minusValue.toFixed(2),
  }),
};

export const DELIBERATIONS: CriteriaGroup<DeliberationSettings> = {
  action: 'school.deliberation_settings',
  read: (s) => ({
    allMembersFor: [...s.quorumAllKinds].sort(),
    tieRule: s.tieRule as TieRule,
  }),
  write: (i) => ({ quorumAllKinds: [...new Set(i.allMembersFor)].sort(), tieRule: i.tieRule }),
};

export const STAFF_LEAVE: CriteriaGroup<StaffLeaveSettings> = {
  action: 'school.staff_leave_settings',
  read: (s) => ({
    holidayDaysPerYear: s.staffHolidayDays,
    personalDaysPerYear: s.staffPersonalDays,
    law104DaysPerMonth: s.staffLaw104DaysPerMonth,
    shortPermitMaxMinutes: s.staffShortPermitMaxMinutes,
    shortPermitMinutesPerYear: s.staffShortPermitMinutesPerYear,
    noticeDays: s.staffNoticeDays,
  }),
  write: (i) => ({
    staffHolidayDays: i.holidayDaysPerYear,
    staffPersonalDays: i.personalDaysPerYear,
    staffLaw104DaysPerMonth: i.law104DaysPerMonth,
    staffShortPermitMaxMinutes: i.shortPermitMaxMinutes,
    staffShortPermitMinutesPerYear: i.shortPermitMinutesPerYear,
    staffNoticeDays: i.noticeDays,
  }),
};

export const TEXTBOOK_CAPS: CriteriaGroup<TextbookCapsSettings> = {
  action: 'school.textbook_caps_settings',
  read: (s) => ({
    capsCents: s.textbookCapsCents.map((c) => (c > 0 ? c : null)),
    tolerancePercent: s.textbookCapTolerancePercent,
  }),
  write: (i) => ({
    textbookCapsCents: i.capsCents.map((c) => c ?? 0),
    textbookCapTolerancePercent: i.tolerancePercent,
  }),
};

export const TRIPS: CriteriaGroup<TripSettings> = {
  action: 'school.trip_settings',
  read: (s) => ({ classAwayPercent: s.tripClassAwayPercent }),
  write: (i) => ({ tripClassAwayPercent: i.classAwayPercent }),
};

/**
 * How the cover dashboard ranks candidates: the school's criteria, first to last. A value the
 * register no longer knows is skipped rather than breaking the dashboard.
 */
export const COVER: CriteriaGroup<CoverSettings> = {
  action: 'school.cover_settings',
  read: (s) => ({ criteria: knownCriteria(s.coverCriteria) }),
  write: (i) => ({ coverCriteria: [...i.criteria] }),
};

function knownCriteria(stored: readonly string[]): CoverCriterion[] {
  const known = stored.filter((c) => checkCoverCriteria([c]).ok);
  return [...new Set(known)] as CoverCriterion[];
}

/**
 * The school's model of the minutes of a scrutinio and the words of the outcomes (CONF-10). Not
 * yet chosen (null), or a word the register added later and the school never set: the register's
 * suggestion. A choice equal to the suggestion is stored as is.
 */
export const SCRUTINY_MINUTES: CriteriaGroup<ScrutinyMinutesSettings> = {
  action: 'school.scrutiny_minutes_settings',
  read: (s) => ({
    template: s.scrutinyMinutesTemplate ?? DEFAULT_MINUTES_TEMPLATE,
    labels: minutesLabels(s.scrutinyMinutesLabels),
  }),
  write: (i) => ({ scrutinyMinutesTemplate: i.template, scrutinyMinutesLabels: { ...i.labels } }),
  check: (i) => {
    const check = checkMinutesTemplate(i.template);
    if (check.ok) return;
    if (check.reason === 'unknown_placeholder')
      throw badRequest(
        'unknown_placeholder',
        `Il segnaposto {${check.placeholder}} non esiste: usa ${MINUTES_PLACEHOLDERS.map((p) => `{${p}}`).join(', ')}.`,
      );
    throw badRequest(
      'students_required',
      'Il modello deve contenere {students}: l’elenco degli esiti.',
    );
  },
};

/** The register's suggested model, shown next to the school's one to go back to it. */
export const DEFAULT_SCRUTINY_MINUTES: ScrutinyMinutesSettings = {
  template: DEFAULT_MINUTES_TEMPLATE,
  labels: DEFAULT_MINUTES_LABELS,
};

function minutesLabels(stored: Record<string, string> | null): MinutesLabels {
  const labels = { ...DEFAULT_MINUTES_LABELS };
  for (const key of Object.keys(labels) as (keyof MinutesLabels)[]) {
    const value = stored?.[key];
    if (typeof value === 'string' && value.trim()) labels[key] = value;
  }
  return labels;
}

/** The model of the minutes of the school of the transaction, for `scrutinyMinutesDraft`. */
export async function scrutinyMinutesOf(tx: TenantTransaction): Promise<ScrutinyMinutesSettings> {
  const school = await schoolOf(tx);
  return school ? SCRUTINY_MINUTES.read(school) : DEFAULT_SCRUTINY_MINUTES;
}

/** The cover criteria of the school of the transaction, for `rankCandidates`. */
export async function coverCriteriaOf(tx: TenantTransaction): Promise<readonly CoverCriterion[]> {
  const school = await schoolOf(tx);
  return school ? COVER.read(school).criteria : DEFAULT_COVER_CRITERIA;
}

/** The spending caps of the books in the school of the transaction. */
export async function textbookCapsOf(tx: TenantTransaction): Promise<TextbookCapsSettings> {
  const school = await schoolOf(tx);
  return school
    ? TEXTBOOK_CAPS.read(school)
    : { capsCents: [null, null, null, null, null], tolerancePercent: 10 };
}

/** The quorum and tie rules of a kind of body in the school of the transaction. */
export async function deliberationRulesOf(
  tx: TenantTransaction,
  kind: BodyKind,
): Promise<{ quorumRule: QuorumRule; tieRule: TieRule }> {
  const school = await schoolOf(tx);
  if (!school) return { quorumRule: DEFAULT_QUORUM_RULES[kind], tieRule: DEFAULT_TIE_RULE };
  return {
    quorumRule: school.quorumAllKinds.includes(kind) ? 'all' : DEFAULT_QUORUM_RULES[kind],
    tieRule: school.tieRule as TieRule,
  };
}

/** The CCNL limits of the school of the transaction, for `checkStaffRequest`. */
export async function staffLeaveRulesOf(tx: TenantTransaction): Promise<StaffLeaveRules> {
  const school = await schoolOf(tx);
  // The six days of ferie on lessons (PERS-7) are a rule of the CCNL, not a setting yet.
  return school
    ? { ...DEFAULT_STAFF_LEAVE_RULES, ...STAFF_LEAVE.read(school) }
    : DEFAULT_STAFF_LEAVE_RULES;
}

async function schoolOf(tx: TenantTransaction): Promise<School | undefined> {
  const [school] = await tx.select().from(schools);
  return school;
}

/** The risk thresholds of the school of the transaction, for `dropoutRisk`. */
export async function riskThresholdsOf(tx: TenantTransaction): Promise<RiskThresholds> {
  const school = await schoolOf(tx);
  return school ? RISK.read(school) : DEFAULT_RISK_THRESHOLDS;
}

/** The yearly hours the classes of the school must reach, for `hoursProgress`. */
export async function hoursRequirementsOf(
  tx: TenantTransaction,
): Promise<readonly HoursRequirement[]> {
  const school = await schoolOf(tx);
  if (!school) return DEFAULT_HOURS_REQUIREMENTS;
  const minutes = {
    civic_education: school.civicEducationMinutes,
    orientation: school.orientationMinutes,
  } as const;
  return DEFAULT_HOURS_REQUIREMENTS.map((req) => {
    const value = minutes[req.tag as keyof typeof minutes];
    if (value === undefined) return req;
    const levels = Object.keys(req.minutesByLevel).map(Number);
    return { ...req, minutesByLevel: Object.fromEntries(levels.map((l) => [l, value])) };
  });
}

export { schoolOf };
