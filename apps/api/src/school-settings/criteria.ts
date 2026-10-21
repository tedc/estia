import type {
  GradeScaleSettings,
  HoursSettings,
  OrganisationSettings,
  RiskSettings,
  ScrutinySettings,
} from '@registro/contracts';
import { schools, type TenantTransaction } from '@registro/db';
import {
  DEFAULT_HOURS_REQUIREMENTS,
  DEFAULT_RISK_THRESHOLDS,
  type HoursRequirement,
  type RiskThresholds,
} from '@registro/domain';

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
