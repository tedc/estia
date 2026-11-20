import { blanksOf, isAutoCorrected, itemCount, roundPoints } from './points';
import type { PaperVersion, Row, VersionExercise } from './versions';
import { versionExercises } from './versions';

/**
 * Correcting a paper: the teacher marks what the student answered (the letter circled, V or F,
 * the word written) and the tool counts; for open answers and calculations the teacher gives the
 * points. A paper is «Elaborato 3», never a name: the name is matched by hand, in the page, only
 * when the grades go to the register.
 */

export type ExerciseAnswer =
  /** Indexes of the printed options the student chose. */
  | { kind: 'choice'; chosen: number[] }
  /** By statement id. */
  | { kind: 'true_false'; chosen: Record<string, boolean> }
  /** What the student wrote in each blank, in order. */
  | { kind: 'fill'; written: string[] }
  /** By left pair id: the pair id of the right item chosen. */
  | { kind: 'match'; chosen: Record<string, string> }
  /** By item id: the position (1…n) the student wrote. */
  | { kind: 'order'; positions: Record<string, number> };

export interface CorrectedPaper {
  id: string;
  /** «Elaborato 1»: a number, never a name. */
  number: number;
  row: Row;
  simplified: boolean;
  answers: Record<string, ExerciseAnswer>;
  /** Points the teacher gives: always for open answers, in place of the count for the others. */
  manualPoints: Record<string, number>;
}

export interface ExerciseScore {
  exerciseId: string;
  number: number;
  points: number;
  maxPoints: number;
  /** An open answer still without points: the paper is not finished. */
  waiting: boolean;
  /** The teacher's points replace the count. */
  manual: boolean;
}

export interface PaperScore {
  points: number;
  maxPoints: number;
  exercises: ExerciseScore[];
  /** Every open answer has its points. */
  complete: boolean;
}

/** As a teacher reads a written word: case, spaces, accents typed as apostrophes, a final dot. */
export function normalizeAnswer(text: string): string {
  return text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.;,!]+$/, '')
    .trim();
}

function countRight(v: VersionExercise, answer: ExerciseAnswer | undefined): number {
  const e = v.exercise;
  if (!answer) return 0;
  switch (e.kind) {
    case 'choice': {
      if (answer.kind !== 'choice' || !v.choice) return 0;
      const chosen = [...new Set(answer.chosen)].sort();
      const right = [...v.choice.correct].sort();
      return chosen.length === right.length && chosen.every((x, i) => x === right[i]) ? 1 : 0;
    }
    case 'true_false':
      if (answer.kind !== 'true_false') return 0;
      return e.statements.filter((s) => answer.chosen[s.id] === s.answer).length;
    case 'fill': {
      if (answer.kind !== 'fill') return 0;
      return blanksOf(e).filter((accepted, i) => {
        const written = normalizeAnswer(answer.written[i] ?? '');
        return written !== '' && accepted.some((a) => normalizeAnswer(a) === written);
      }).length;
    }
    case 'match':
      if (answer.kind !== 'match') return 0;
      return e.pairs.filter((p) => answer.chosen[p.id] === p.id).length;
    case 'order':
      if (answer.kind !== 'order') return 0;
      return e.items.filter((item, i) => answer.positions[item.id] === i + 1).length;
    default:
      return 0;
  }
}

export function scoreExercise(
  v: VersionExercise,
  answer: ExerciseAnswer | undefined,
  manual: number | undefined,
): ExerciseScore {
  const max = v.exercise.points;
  const base = { exerciseId: v.exercise.id, number: v.number, maxPoints: max };
  if (manual !== undefined && Number.isFinite(manual))
    return {
      ...base,
      points: roundPoints(Math.min(max, Math.max(0, manual))),
      waiting: false,
      manual: true,
    };
  if (!isAutoCorrected(v.exercise)) return { ...base, points: 0, waiting: true, manual: false };
  const items = itemCount(v.exercise);
  const points = items > 0 ? (countRight(v, answer) / items) * max : 0;
  return { ...base, points: roundPoints(points), waiting: false, manual: false };
}

export function scorePaper(version: PaperVersion, paper: CorrectedPaper): PaperScore {
  const exercises = versionExercises(version).map((v) =>
    scoreExercise(v, paper.answers[v.exercise.id], paper.manualPoints[v.exercise.id]),
  );
  return {
    points: roundPoints(exercises.reduce((t, x) => t + x.points, 0)),
    maxPoints: version.maxPoints,
    exercises,
    complete: exercises.every((x) => !x.waiting),
  };
}

/** The next paper to correct: the next number, the version of the previous one. */
export function newCorrectedPaper(
  existing: readonly CorrectedPaper[],
  version: { row: Row; simplified: boolean },
): CorrectedPaper {
  const number = existing.reduce((m, p) => Math.max(m, p.number), 0) + 1;
  return {
    id: `p${number}`,
    number,
    row: version.row,
    simplified: version.simplified,
    answers: {},
    manualPoints: {},
  };
}
