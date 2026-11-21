import {
  campuses,
  classGroups,
  schoolLevelRules as schoolLevelRulesTable,
  schools,
  type TenantTransaction,
} from '@registro/db';
import {
  type SchoolLevel,
  type SchoolLevelOverrides,
  type SchoolLevelRules,
  type SchoolWideRules,
  schoolLevelRules,
} from '@registro/domain';
import { eq } from 'drizzle-orm';

type OverrideRow = typeof schoolLevelRulesTable.$inferSelect;

/** The school-wide values of the `schools` row: the default of each level (ORD-3). */
export async function schoolWideRulesOf(tx: TenantTransaction): Promise<SchoolWideRules | null> {
  const [s] = await tx
    .select({
      passMark: schools.passMark,
      maxDebtSubjects: schools.maxDebtSubjects,
      civicEducationMinutes: schools.civicEducationMinutes,
      orientationMinutes: schools.orientationMinutes,
      studentsPerCompanion: schools.studentsPerCompanion,
    })
    .from(schools);
  if (!s) return null;
  return {
    passMark: Number(s.passMark),
    maxDebtSubjects: s.maxDebtSubjects,
    civicEducationHours: Math.round(s.civicEducationMinutes / 60),
    orientationHours: Math.round(s.orientationMinutes / 60),
    studentsPerCompanion: s.studentsPerCompanion,
  };
}

/** A stored row as the domain reads it: null columns keep the default. */
export function overridesOf(row: OverrideRow | undefined): SchoolLevelOverrides {
  if (!row) return {};
  const hours = (minutes: number | null) => (minutes === null ? null : Math.round(minutes / 60));
  return {
    judgementScale: row.judgementScale,
    behaviourScale: row.behaviourScale,
    passMark: row.passMark === null ? null : Number(row.passMark),
    maxDebtSubjects: row.maxDebtSubjects,
    civicEducationHours: hours(row.civicEducationMinutes),
    orientationHours: hours(row.orientationMinutes),
    studentsPerCompanion: row.studentsPerCompanion,
    dailyEvaluation: row.dailyEvaluation as SchoolLevelOverrides['dailyEvaluation'],
    dailyJudgementScale: row.dailyJudgementScale,
    familyDailyJudgements:
      row.familyDailyJudgements as SchoolLevelOverrides['familyDailyJudgements'],
  };
}

/** What the school of the transaction changed for each of its levels. */
export async function overridesByLevel(
  tx: TenantTransaction,
): Promise<Map<SchoolLevel, OverrideRow>> {
  const rows = await tx.select().from(schoolLevelRulesTable);
  return new Map(rows.map((r) => [r.schoolLevel, r]));
}

/** The rules of a level in the school of the transaction: law, school, level. */
export async function levelRulesOf(
  tx: TenantTransaction,
  schoolLevel: SchoolLevel,
): Promise<SchoolLevelRules> {
  const [row] = await tx
    .select()
    .from(schoolLevelRulesTable)
    .where(eq(schoolLevelRulesTable.schoolLevel, schoolLevel));
  return schoolLevelRules(schoolLevel, await schoolWideRulesOf(tx), overridesOf(row));
}

/**
 * «The rules of this class» (ORD-3, point 4): the one function the modules ask instead of
 * checking `level === 5`. `null` for a class the school of the transaction does not have.
 */
export async function classRulesOf(
  tx: TenantTransaction,
  classGroupId: string,
): Promise<{ schoolLevel: SchoolLevel; year: number | null; rules: SchoolLevelRules } | null> {
  const [cls] = await tx
    .select({ schoolLevel: classGroups.schoolLevel, level: classGroups.level })
    .from(classGroups)
    .where(eq(classGroups.id, classGroupId));
  if (!cls) return null;
  return {
    schoolLevel: cls.schoolLevel,
    year: cls.level,
    rules: await levelRulesOf(tx, cls.schoolLevel),
  };
}

/** The levels the school uses, in its classes and its plessi. */
export async function levelsInUse(tx: TenantTransaction): Promise<Set<SchoolLevel>> {
  const classes = await tx.selectDistinct({ l: classGroups.schoolLevel }).from(classGroups);
  const plessi = await tx.selectDistinct({ l: campuses.schoolLevel }).from(campuses);
  const used = new Set<SchoolLevel>();
  for (const { l } of [...classes, ...plessi]) if (l) used.add(l);
  return used;
}
