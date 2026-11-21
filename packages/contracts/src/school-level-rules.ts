import { z } from 'zod';
import { SCHOOL_LEVELS } from './structure';

/**
 * The rules of each school level (ORD-3), as in packages/domain/src/school-level-rules.ts. The
 * enumerations repeat packages/domain/src/vocabulary.ts; responses carry them as plain strings, so
 * clients tolerate values added later.
 */
export const EVALUATION_FORMS = ['none', 'judgements', 'tenths'] as const;
export const BEHAVIOUR_FORMS = ['none', 'judgement', 'tenths'] as const;
export const LEVEL_CLOSURES = [
  'none',
  'next_level',
  'first_cycle_exam',
  'state_exam',
  'level_certificate',
] as const;
/** The values a school may change for a level; everything else is fixed by the law. */
export const SCHOOL_LEVEL_CHANGEABLE = [
  'judgementScale',
  'behaviourScale',
  'passMark',
  'maxDebtSubjects',
  'civicEducationHours',
  'orientationHours',
  'studentsPerCompanion',
  'dailyEvaluation',
  'dailyJudgementScale',
  'familyDailyJudgements',
] as const;
/** What the family sees of everyday judgements between periods (ORD-8). */
export const FAMILY_JUDGEMENT_VISIBILITIES = ['all', 'chosen', 'none'] as const;

export const SchoolLevelParamSchema = z.enum(SCHOOL_LEVELS);

const Years = z.array(z.number().int());

/** The rules of a level as they apply in the school (law, then school, then the level). */
export const SchoolLevelRulesSchema = z.object({
  schoolLevel: z.string(),
  /** Years of course (periods for the adults); null for the infanzia. */
  years: z.object({ min: z.number().int(), max: z.number().int() }).nullable(),
  finalYear: z.number().int().nullable(),
  /** `none`, `judgements`, `tenths` (EVALUATION_FORMS). */
  evaluation: z.string(),
  judgementScale: z.array(z.string()),
  passMark: z.number().nullable(),
  /** `none`, `judgement`, `tenths` (BEHAVIOUR_FORMS). */
  behaviour: z.string(),
  behaviourScale: z.array(z.string()),
  /** What closes the final year (LEVEL_CLOSURES). */
  finalOutcome: z.string(),
  creditYears: Years,
  suspendedJudgement: z.boolean(),
  maxDebtSubjects: z.number().int().nullable(),
  /** Share of the personal annual hours to attend; null where there is no quota. */
  attendanceShare: z.number().nullable(),
  civicEducationHours: z.number().int().nullable(),
  orientationHours: z.number().int().nullable(),
  orientationCurricularYears: Years,
  competenceCertificationYears: Years,
  studentsPerCompanion: z.number().int(),
  /** How everyday tests are evaluated (EVALUATION_FORMS, ORD-8). */
  dailyEvaluation: z.string(),
  /** Their judgements, best first: empty with marks. */
  dailyJudgementScale: z.array(z.string()),
  /** What the family sees of them between periods (FAMILY_JUDGEMENT_VISIBILITIES). */
  familyDailyJudgements: z.string(),
});

const Scale = z.array(z.string().trim().min(1).max(60)).min(2).max(10);

/** What the school changed for a level, as the responses carry it. */
const SchoolLevelOverridesShape = z.object({
  judgementScale: Scale.nullable().optional(),
  behaviourScale: Scale.nullable().optional(),
  passMark: z.number().min(1).max(10).multipleOf(0.25).nullable().optional(),
  maxDebtSubjects: z.number().int().min(0).max(14).nullable().optional(),
  civicEducationHours: z.number().int().min(0).max(500).nullable().optional(),
  orientationHours: z.number().int().min(0).max(500).nullable().optional(),
  studentsPerCompanion: z.number().int().min(1).max(100).nullable().optional(),
  dailyEvaluation: z.enum(['judgements', 'tenths']).nullable().optional(),
  dailyJudgementScale: Scale.nullable().optional(),
  familyDailyJudgements: z.enum(FAMILY_JUDGEMENT_VISIBILITIES).nullable().optional(),
});

/**
 * What the school changes for a level. A field left out or null keeps the school's own value
 * (or the law's where the school has none): writing replaces what the school had changed.
 * Strict: a value the law fixes (`attendanceShare`, `creditYears`, …) or a misspelt field is
 * refused, instead of being dropped while the rest of the level goes back to the default.
 */
export const SchoolLevelOverridesSchema = SchoolLevelOverridesShape.strict();

export const RuleSourceSchema = z.object({
  /** The norm the value follows («D.Lgs. 62/2017, art. 5, c. 1»). */
  norm: z.string(),
  /** Collected from secondary sources: to check with the official text (ORD-30). */
  toVerify: z.boolean(),
});

/** A level of the school with its rules, the law's, what the school changed and the norms. */
export const SchoolLevelRulesViewSchema = z.object({
  schoolLevel: z.string(),
  /** Whether the school has classes or plessi of this level. */
  inUse: z.boolean(),
  rules: SchoolLevelRulesSchema,
  law: SchoolLevelRulesSchema,
  overrides: SchoolLevelOverridesShape,
  /** The values the school may change for this level (of SCHOOL_LEVEL_CHANGEABLE). */
  changeable: z.array(z.string()),
  sources: z.record(z.string(), RuleSourceSchema),
});

export const SchoolLevelRulesListSchema = z.object({
  levels: z.array(SchoolLevelRulesViewSchema),
});

/** The rules of one class: its level and the rules that apply to it. */
export const ClassRulesSchema = z.object({
  classGroupId: z.string(),
  schoolLevel: z.string(),
  /** The year of course of the class; null in the infanzia. */
  year: z.number().int().nullable(),
  /** Whether the year closes the level. */
  isFinalYear: z.boolean(),
  rules: SchoolLevelRulesSchema,
});

export type SchoolLevelRulesResponse = z.infer<typeof SchoolLevelRulesSchema>;
export type SchoolLevelOverridesInput = z.infer<typeof SchoolLevelOverridesSchema>;
export type SchoolLevelRulesView = z.infer<typeof SchoolLevelRulesViewSchema>;
export type SchoolLevelRulesList = z.infer<typeof SchoolLevelRulesListSchema>;
export type ClassRules = z.infer<typeof ClassRulesSchema>;
