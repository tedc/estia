import { JUSTIFICATION_MOTIVES, type JustificationMotive } from './vocabulary';

/**
 * Student-athletes of high level (programme «Studenti-atleti di alto livello», DM 279/2018,
 * renewed every year by a note of the Ministry): the school recognises the student for a school
 * year, with the discipline, the sporting level, a school tutor and an external sport tutor (name
 * and club only: the sport tutor has no access to the register). The class council then writes
 * and approves the PFP (`STUDENT_PLAN_KINDS`).
 *
 * The sporting levels the note accepts change with the note: the school keeps its own list, these
 * are only the starting point (to be verified with the note of the year).
 */
export const DEFAULT_SPORT_LEVELS = [
  'Atleta di interesse nazionale riconosciuto dalla federazione o dalla disciplina associata',
  'Atleta in competizioni nazionali o internazionali (campionati italiani, europei, mondiali)',
  'Atleta di squadra professionistica o di serie A',
  'Atleta paralimpico riconosciuto dal CIP',
  'Arbitro o giudice di livello nazionale',
] as const;

/**
 * What the school decides about its student-athletes: the sporting levels it accepts (from the
 * note of the year), whether the dedicated motive of a justification is only for recognised
 * student-athletes, and for which motives a justified absence is proposed as a derogation (the
 * deroghe are the teachers' board's, DPR 122/2009, art. 14, c. 7; the coordinator confirms).
 */
export interface StudentAthleteOptions {
  sportLevels: readonly string[];
  sportMotiveRequiresAthlete: boolean;
  derogationMotives: readonly JustificationMotive[];
}

export const DEFAULT_STUDENT_ATHLETE_OPTIONS: StudentAthleteOptions = {
  sportLevels: DEFAULT_SPORT_LEVELS,
  sportMotiveRequiresAthlete: true,
  derogationMotives: ['sport_competition'],
};

export const MAX_SPORT_LEVELS = 20;

export type SportLevelsCheck =
  | { ok: true; levels: string[] }
  | { ok: false; reason: 'no_sport_levels' | 'too_many_sport_levels' | 'duplicate_sport_level' };

/** At least one level, at most twenty, none repeated (case and spaces aside); trimmed. */
export function checkSportLevels(levels: readonly string[]): SportLevelsCheck {
  const trimmed = levels.map((l) => l.trim()).filter((l) => l.length > 0);
  if (trimmed.length === 0) return { ok: false, reason: 'no_sport_levels' };
  if (trimmed.length > MAX_SPORT_LEVELS) return { ok: false, reason: 'too_many_sport_levels' };
  const seen = new Set<string>();
  for (const l of trimmed) {
    const key = l.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return { ok: false, reason: 'duplicate_sport_level' };
    seen.add(key);
  }
  return { ok: true, levels: trimmed };
}

/**
 * The level of a new recognition must be one of the school's list: a level the school removed
 * later stays on the recognitions already recorded.
 */
export function isSportLevelOf(level: string, levels: readonly string[]): boolean {
  const key = level.trim().toLowerCase();
  return levels.some((l) => l.trim().toLowerCase() === key);
}

export type SportMotiveCheck = { ok: true } | { ok: false; reason: 'not_student_athlete' };

/**
 * May a justification carry a sporting motive? No motive is always fine; with one, the student
 * must be a recognised student-athlete on that date, unless the school allows it to anyone.
 */
export function checkSportMotive(input: {
  motive: JustificationMotive | null | undefined;
  /** A standing recognition for the school year of the absence. */
  athlete: boolean;
  options: Pick<StudentAthleteOptions, 'sportMotiveRequiresAthlete'>;
}): SportMotiveCheck {
  if (!input.motive) return { ok: true };
  if (input.options.sportMotiveRequiresAthlete && !input.athlete)
    return { ok: false, reason: 'not_student_athlete' };
  return { ok: true };
}

/**
 * The motives a justification form offers for a student on a date: every motive when the school
 * opens them to anyone, else only to a recognised student-athlete (the same rule as
 * `checkSportMotive`, so the form never offers what the API refuses).
 */
export function sportMotivesOffered(input: {
  athlete: boolean;
  options: Pick<StudentAthleteOptions, 'sportMotiveRequiresAthlete'>;
}): JustificationMotive[] {
  return !input.options.sportMotiveRequiresAthlete || input.athlete
    ? [...JUSTIFICATION_MOTIVES]
    : [];
}

/**
 * Whether accepting this justification proposes the derogation: only for the motives the school
 * chose (by default a competition, not a training). The coordinator still decides.
 */
export function suggestsDerogation(
  motive: JustificationMotive | null | undefined,
  options: Pick<StudentAthleteOptions, 'derogationMotives'>,
): boolean {
  return Boolean(motive) && options.derogationMotives.includes(motive as JustificationMotive);
}
