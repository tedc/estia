/**
 * Statistics and alerts for the people who run the school: grade distributions, a grade trend,
 * the risk of dropping out from the signals the register already has. Thresholds are parameters.
 */

/** How many grades fall in each whole grade 1–10 (a 6½ counts as 6). */
export function gradeDistribution(values: readonly number[]): { grade: number; count: number }[] {
  const counts = Array.from({ length: 10 }, (_, i) => ({ grade: i + 1, count: 0 }));
  for (const v of values) {
    const bucket = Math.min(10, Math.max(1, Math.floor(v)));
    (counts[bucket - 1] as { count: number }).count++;
  }
  return counts;
}

/**
 * The change between the average of the earlier half of the grades and of the later half, in
 * date order; `null` with fewer than four grades (too few to speak of a trend).
 */
export function gradeTrend(grades: readonly { date: string; value: number }[]): number | null {
  if (grades.length < 4) return null;
  const sorted = [...grades].sort((a, b) => a.date.localeCompare(b.date));
  const half = Math.floor(sorted.length / 2);
  const avg = (xs: { value: number }[]) => xs.reduce((s, g) => s + g.value, 0) / xs.length;
  return Math.round((avg(sorted.slice(half)) - avg(sorted.slice(0, half))) * 100) / 100;
}

export interface RiskThresholds {
  /** Share of the annual timetable missed (deroghe excluded) from which absences are a signal. */
  absenceShare: number;
  /** Fall of the average (later half vs earlier half) from which grades are a signal. */
  gradeDrop: number;
  /** Disciplinary notes from which behaviour is a signal. */
  disciplinaryNotes: number;
  /** Insufficient averages (subjects) from which results are a signal. */
  insufficientSubjects: number;
}

export const DEFAULT_RISK_THRESHOLDS: RiskThresholds = {
  absenceShare: 0.15,
  gradeDrop: 1,
  disciplinaryNotes: 3,
  insufficientSubjects: 3,
};

export type RiskSignal = 'absences' | 'grades_falling' | 'notes' | 'insufficient_subjects';

export interface RiskInput {
  /** Counted absent minutes / annual minutes; `null` without a monte ore. */
  absenceShare: number | null;
  trend: number | null;
  disciplinaryNotes: number;
  insufficientSubjects: number;
}

/**
 * The signals of dropping out a student shows, and a level: none, attention (one signal), high
 * (two or more). Signals, not a judgement: the council reads them.
 */
export function dropoutRisk(
  input: RiskInput,
  thresholds: RiskThresholds = DEFAULT_RISK_THRESHOLDS,
): { level: 'none' | 'attention' | 'high'; signals: RiskSignal[] } {
  const signals: RiskSignal[] = [];
  if (input.absenceShare !== null && input.absenceShare >= thresholds.absenceShare)
    signals.push('absences');
  if (input.trend !== null && input.trend <= -thresholds.gradeDrop) signals.push('grades_falling');
  if (input.disciplinaryNotes >= thresholds.disciplinaryNotes) signals.push('notes');
  if (input.insufficientSubjects >= thresholds.insufficientSubjects)
    signals.push('insufficient_subjects');
  return {
    level: signals.length === 0 ? 'none' : signals.length === 1 ? 'attention' : 'high',
    signals,
  };
}

/**
 * Who reads the dropout-risk signals of a class, chosen by the school after its impact assessment
 * (GDPR art. 35, `docs/compliance/dpia-rischio-dispersione.md`): its teachers and the
 * administration (the default, as before), only the coordinator and the presidenza, only the
 * presidenza, or nobody (the signals are not computed). Values are added, never renamed.
 */
export const DROPOUT_RISK_AUDIENCES = [
  'class_teachers',
  'coordinator',
  'presidenza',
  'off',
] as const;
export type DropoutRiskAudience = (typeof DROPOUT_RISK_AUDIENCES)[number];
export const DEFAULT_DROPOUT_RISK_AUDIENCE: DropoutRiskAudience = 'class_teachers';

/** What the reader is for the class: the access rules of the API decide each flag. */
export interface DropoutRiskReader {
  /** Dirigente or vicepreside. */
  presidenza: boolean;
  /** The administration of the school (presidenza and segreteria). */
  admin: boolean;
  /** The coordinator of the class. */
  coordinator: boolean;
  /** A teacher with a valid teaching post in the class. */
  classTeacher: boolean;
}

/** Whether the reader sees the dropout-risk signals of the class under the school's choice. */
export function mayReadDropoutRisk(
  reader: DropoutRiskReader,
  audience: DropoutRiskAudience = DEFAULT_DROPOUT_RISK_AUDIENCE,
): boolean {
  switch (audience) {
    case 'off':
      return false;
    case 'presidenza':
      return reader.presidenza;
    case 'coordinator':
      return reader.presidenza || reader.coordinator;
    case 'class_teachers':
      return reader.admin || reader.classTeacher;
    default:
      // An audience this version does not know: the narrowest reading.
      return false;
  }
}
