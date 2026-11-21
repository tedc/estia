import { sql } from 'drizzle-orm';
import { check, numeric, pgTable, smallint, text, timestamp, unique } from 'drizzle-orm/pg-core';
import { tenantColumns, tenantKey } from './columns';
import { schoolLevelEnum } from './enums';
import { users } from './users';

/**
 * What a school changes of the rules of one of its levels (ORD-3, `slr_…`): only the values the
 * school decides (packages/domain/src/school-level-rules.ts › SCHOOL_LEVEL_CHANGEABLE); a null
 * column keeps the school's own value of `schools` or, where the level has none, the law's. One
 * row per school and level, written again when the presidenza changes it (a parameter, not an act:
 * every change is in `audit_log`); never deleted, null columns are the way back to the default.
 */
export const schoolLevelRules = pgTable(
  'school_level_rules',
  {
    ...tenantColumns(),
    schoolLevel: schoolLevelEnum('school_level').notNull(),
    // The judgements of learning, best first (primaria, CPIA alfabetizzazione).
    judgementScale: text('judgement_scale').array(),
    // The judgements of behaviour, best first (primaria).
    behaviourScale: text('behaviour_scale').array(),
    // The pass mark of averages during the year, where marks are in tenths.
    passMark: numeric('pass_mark', { precision: 4, scale: 2 }),
    // Most insufficient subjects for a suspended judgement, where there is one.
    maxDebtSubjects: smallint('max_debt_subjects'),
    // Hours a year, in minutes like `schools`: Educazione civica and orientation.
    civicEducationMinutes: smallint('civic_education_minutes'),
    orientationMinutes: smallint('orientation_minutes'),
    studentsPerCompanion: smallint('students_per_companion'),
    // Everyday tests (ORD-8): `judgements` or `tenths`, their judgements best first, and what the
    // family sees of them between periods (`all`, `chosen`, `none`).
    dailyEvaluation: text('daily_evaluation'),
    dailyJudgementScale: text('daily_judgement_scale').array(),
    familyDailyJudgements: text('family_daily_judgements'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    updatedBy: text('updated_by').references(() => users.id),
  },
  (t) => [
    tenantKey('school_level_rules', t),
    unique('school_level_rules_level_unique').on(t.schoolId, t.schoolLevel),
    check(
      'school_level_rules_values_check',
      sql`(${t.passMark} is null or ${t.passMark} between 1 and 10)
        and (${t.maxDebtSubjects} is null or ${t.maxDebtSubjects} between 0 and 14)
        and (${t.civicEducationMinutes} is null or ${t.civicEducationMinutes} >= 0)
        and (${t.orientationMinutes} is null or ${t.orientationMinutes} >= 0)
        and (${t.studentsPerCompanion} is null or ${t.studentsPerCompanion} > 0)
        and (${t.judgementScale} is null or cardinality(${t.judgementScale}) between 2 and 10)
        and (${t.behaviourScale} is null or cardinality(${t.behaviourScale}) between 2 and 10)`,
    ),
    check(
      'school_level_rules_daily_check',
      sql`(${t.dailyEvaluation} is null or ${t.dailyEvaluation} in ('judgements', 'tenths'))
        and (${t.dailyJudgementScale} is null or cardinality(${t.dailyJudgementScale}) between 2 and 10)
        and (${t.familyDailyJudgements} is null or ${t.familyDailyJudgements} in ('all', 'chosen', 'none'))`,
    ),
  ],
);
