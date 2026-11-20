import type { SchoolLevel } from './vocabulary';

/**
 * The years of course (`level` of a class) each school level has (ORD-2). The infanzia has
 * sections without a year (null); the CPIA and the adult courses count their periods or levels:
 * 1 = A1 or first period, 2 = A2 or second period, 3 = third period (DPR 263/2012, to verify
 * with ORD-23 and ORD-30). The same ranges are a CHECK of `class_groups` in the database.
 */
export const SCHOOL_LEVEL_YEARS: Record<SchoolLevel, { min: number; max: number } | null> = {
  infanzia: null,
  primaria: { min: 1, max: 5 },
  secondaria_primo_grado: { min: 1, max: 3 },
  secondaria_secondo_grado: { min: 1, max: 5 },
  cpia_alfabetizzazione: { min: 1, max: 2 },
  cpia_primo_livello: { min: 1, max: 2 },
  adulti_secondo_livello: { min: 1, max: 3 },
};

/** The level of the register before ORD-2: every class created so far is of the superiori. */
export const LEGACY_SCHOOL_LEVEL: SchoolLevel = 'secondaria_secondo_grado';

/** Whether a year of course fits the school level: none for the infanzia, its range otherwise. */
export function isValidClassYear(schoolLevel: SchoolLevel, level: number | null): boolean {
  const years = SCHOOL_LEVEL_YEARS[schoolLevel];
  if (!years) return level === null;
  return level !== null && Number.isInteger(level) && level >= years.min && level <= years.max;
}

/**
 * The school level of a new class when the request does not say it: the plesso's, otherwise the
 * only level the school already uses (in its classes and plessi), otherwise, for a school with no
 * level yet, the level of the register before ORD-2. A school with more levels and a class
 * without a plesso that says it gets `null`: the office must choose.
 */
export function initialSchoolLevel(input: {
  campusLevel: SchoolLevel | null;
  schoolLevels: readonly SchoolLevel[];
}): SchoolLevel | null {
  if (input.campusLevel) return input.campusLevel;
  const used = new Set(input.schoolLevels);
  if (used.size === 1) return [...used][0] as SchoolLevel;
  if (used.size === 0) return LEGACY_SCHOOL_LEVEL;
  return null;
}

/**
 * The name of a class as the register writes it today: «4ª B», or «Sezione A» for the infanzia,
 * which has no year of course. ORD-4 brings the names of each school level.
 */
export function classLabel(c: { level: number | null; section: string }): string {
  return c.level === null ? `Sezione ${c.section}` : `${c.level}ª ${c.section}`;
}
