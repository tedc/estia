/**
 * From points to a proposed grade. How is the teacher's choice, or the school's when the
 * register says so: bands of percentages («dal 60% il 6») or a line from a lowest to a highest
 * grade through the pass mark, rounded to the step the teacher chooses. The grade is written as a
 * teacher writes it («6½», «7-»), read back by the register with the school's scale.
 */

/** What «+» and «-» are worth, and the range: the same shape as `GradeScale` of the register. */
export interface GradeScale {
  min: number;
  max: number;
  plusValue: number;
  minusValue: number;
}

/** Until the register or the teacher says otherwise: 1-10, «+» and «-» a quarter. */
export const STARTING_SCALE: GradeScale = { min: 1, max: 10, plusValue: 0.25, minusValue: 0.25 };

export interface GradeBand {
  /** From this percentage of the points (included) the grade is `grade`. */
  fromPercent: number;
  grade: number;
}

export const GRADE_STEPS = [1, 0.5, 0.25] as const;
export type GradeStep = (typeof GRADE_STEPS)[number];

export type GradingGrid =
  | { kind: 'bands'; bands: GradeBand[] }
  | {
      kind: 'linear';
      /** The grade of no points. */
      minGrade: number;
      /** The grade of every point. */
      maxGrade: number;
      /** The share of the points that is worth the pass mark. */
      passPercent: number;
      passGrade: number;
      step: GradeStep;
    };

/** A starting line: 3 with nothing, 6 at 60%, 10 with everything, to the half grade. */
export const STARTING_LINEAR: GradingGrid = {
  kind: 'linear',
  minGrade: 3,
  maxGrade: 10,
  passPercent: 60,
  passGrade: 6,
  step: 0.5,
};

/** Starting bands, for a teacher who prefers them: every one can be changed. */
export const STARTING_BANDS: GradingGrid = {
  kind: 'bands',
  bands: [
    { fromPercent: 0, grade: 3 },
    { fromPercent: 30, grade: 4 },
    { fromPercent: 45, grade: 5 },
    { fromPercent: 60, grade: 6 },
    { fromPercent: 70, grade: 7 },
    { fromPercent: 80, grade: 8 },
    { fromPercent: 90, grade: 9 },
    { fromPercent: 97, grade: 10 },
  ],
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function percentOf(points: number, maxPoints: number): number {
  if (!(maxPoints > 0)) return 0;
  return round2(Math.min(100, Math.max(0, (points / maxPoints) * 100)));
}

function roundToStep(value: number, step: number): number {
  return round2(Math.round(value / step) * step);
}

/** The grade, as a number, for a percentage of the points. */
export function gradeForPercent(percent: number, grid: GradingGrid, scale: GradeScale): number {
  let value: number;
  if (grid.kind === 'bands') {
    const sorted = [...grid.bands].sort((a, b) => a.fromPercent - b.fromPercent);
    value = sorted[0]?.grade ?? scale.min;
    for (const band of sorted) if (percent >= band.fromPercent) value = band.grade;
  } else {
    const p = Math.min(100, Math.max(0, percent));
    const raw =
      p <= grid.passPercent
        ? grid.minGrade +
          (grid.passPercent > 0 ? (p / grid.passPercent) * (grid.passGrade - grid.minGrade) : 0)
        : grid.passGrade +
          ((p - grid.passPercent) / (100 - grid.passPercent)) * (grid.maxGrade - grid.passGrade);
    value = roundToStep(raw, grid.step);
  }
  return Math.min(scale.max, Math.max(scale.min, value));
}

/**
 * A grade as the teacher would write it: «7», «6½», «6+» and «7-» when the school's «+» and
 * «-» are worth that much, otherwise with decimals («6,3»).
 */
export function writeGrade(value: number, scale: GradeScale): string {
  const v = round2(value);
  const whole = Math.floor(v);
  const frac = round2(v - whole);
  if (frac === 0) return String(whole);
  if (frac === 0.5) return `${whole}½`;
  if (scale.plusValue > 0 && frac === round2(scale.plusValue)) return `${whole}+`;
  if (scale.minusValue > 0 && round2(1 - frac) === round2(scale.minusValue)) return `${whole + 1}-`;
  return String(v).replace('.', ',');
}

export interface ProposedGrade {
  points: number;
  maxPoints: number;
  percent: number;
  value: number;
  written: string;
}

export function proposeGrade(
  points: number,
  maxPoints: number,
  grid: GradingGrid,
  scale: GradeScale,
): ProposedGrade {
  const percent = percentOf(points, maxPoints);
  const value = gradeForPercent(percent, grid, scale);
  return {
    points: round2(points),
    maxPoints: round2(maxPoints),
    percent,
    value,
    written: writeGrade(value, scale),
  };
}

/** The whole table «punti → voto» for the teacher's key and the printed grid. */
export function gradeTable(
  maxPoints: number,
  grid: GradingGrid,
  scale: GradeScale,
  stepPoints = maxPoints > 40 ? 1 : 0.5,
): { from: number; to: number; written: string }[] {
  const rows: { from: number; to: number; written: string }[] = [];
  if (!(maxPoints > 0)) return rows;
  for (let p = 0; p <= maxPoints + 1e-9; p = round2(p + stepPoints)) {
    const written = proposeGrade(p, maxPoints, grid, scale).written;
    const last = rows[rows.length - 1];
    if (last && last.written === written) last.to = p;
    else rows.push({ from: p, to: p, written });
  }
  return rows;
}

/** What is wrong with a grid the teacher wrote, in Italian; empty when it is good. */
export function gridProblems(grid: GradingGrid, scale: GradeScale): string[] {
  const out: string[] = [];
  const inScale = (g: number) => g >= scale.min && g <= scale.max;
  if (grid.kind === 'bands') {
    if (grid.bands.length === 0) out.push('Serve almeno una fascia.');
    const percents = grid.bands.map((b) => b.fromPercent);
    if (!percents.includes(0)) out.push('Una fascia deve partire da 0%.');
    if (new Set(percents).size !== percents.length)
      out.push('Due fasce partono dalla stessa percentuale.');
    if (percents.some((p) => !(p >= 0 && p <= 100))) out.push('Le percentuali vanno da 0 a 100.');
    if (grid.bands.some((b) => !inScale(b.grade)))
      out.push(`I voti vanno da ${scale.min} a ${scale.max}.`);
    const sorted = [...grid.bands].sort((a, b) => a.fromPercent - b.fromPercent);
    if (sorted.some((b, i) => i > 0 && b.grade < (sorted[i - 1]?.grade ?? 0)))
      out.push('Con più punti il voto non può scendere.');
  } else {
    if (![grid.minGrade, grid.maxGrade, grid.passGrade].every(inScale))
      out.push(`I voti vanno da ${scale.min} a ${scale.max}.`);
    if (!(grid.minGrade <= grid.passGrade && grid.passGrade <= grid.maxGrade))
      out.push('Il voto minimo, la sufficienza e il massimo vanno in ordine.');
    if (!(grid.passPercent > 0 && grid.passPercent < 100))
      out.push('La sufficienza va fra 1% e 99% dei punti.');
  }
  return out;
}
