import type { ChoiceExercise, Exercise, PaperHeader, SheetLayout, TestPaper } from './model';
import { blanksOf, roundPoints } from './points';

/**
 * The paper as it goes on the desks: row A (the order the teacher wrote), row B (options,
 * statements and the right column in another order, the same questions) and the simplified
 * version (exercises left out, fewer options, the word box, the hints). The same paper and seed
 * always give the same sheet, so the key printed today matches the sheet printed yesterday.
 */

export const ROWS = ['A', 'B'] as const;
export type Row = (typeof ROWS)[number];

export interface VersionChoice {
  /** The options as printed, with their index in the teacher's list. */
  options: { text: string; source: number }[];
  /** Indexes in `options` (printed order) of the right ones. */
  correct: number[];
}

export interface VersionExercise {
  exercise: Exercise;
  /** Number on the sheet: 1, 2, 3… across the sections. */
  number: number;
  /** For «scelta multipla». */
  choice: VersionChoice | null;
  /** For «vero o falso»: statement ids in printed order. */
  statementOrder: string[];
  /** For «collega»: pair ids in the order of the right column (letters A, B, C…). */
  rightOrder: string[];
  /** For «metti in ordine»: item ids in printed order (shuffled). */
  shownOrder: string[];
  /** For «completa»: the words of the box, shuffled; empty when there is no box. */
  wordBank: string[];
  /** The hint of the simplified version, or empty. */
  hint: string;
}

export interface VersionSection {
  id: string;
  title: string;
  instructions: string;
  exercises: VersionExercise[];
}

export interface PaperVersion {
  row: Row;
  simplified: boolean;
  header: PaperHeader;
  layout: SheetLayout;
  sections: VersionSection[];
  maxPoints: number;
}

/** Options left in a «scelta multipla» of the simplified version. */
export const SIMPLIFIED_OPTIONS = 3;

/** A small seeded generator (mulberry32): the same seed, the same order, in every browser. */
function generator(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function shuffled<T>(items: readonly T[], seed: number): T[] {
  const out = [...items];
  const next = generator(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const same = <T>(a: readonly T[], b: readonly T[]) => a.every((x, i) => x === b[i]);

/** Shuffled, and never the same as `avoid` when two or more items can move: row B differs. */
function shuffledApart<T>(items: readonly T[], seed: number, avoid: readonly T[]): T[] {
  let out = shuffled(items, seed);
  if (items.length > 1 && same(out, avoid)) out = [...out.slice(1), out[0] as T];
  return out;
}

function versionChoice(
  e: ChoiceExercise,
  row: Row,
  simplified: boolean,
  seed: number,
): VersionChoice {
  // «Solo le lettere»: the options are on a picture, on the board or read aloud, lettered in the
  // teacher's order. Row B and the simplified version must not move or drop them (an empty text
  // is still a letter), or the key would point at another letter than the one on the board.
  if (e.lettersOnly) {
    const options = e.options.map((text, source) => ({ text, source }));
    return {
      options,
      correct: options.flatMap((o) => (e.correct.includes(o.source) ? [o.source] : [])),
    };
  }
  let indexes = e.options.map((_, i) => i).filter((i) => e.options[i]?.trim());
  if (row === 'B') indexes = shuffledApart(indexes, seed, indexes);
  if (simplified && indexes.length > SIMPLIFIED_OPTIONS) {
    const right = indexes.filter((i) => e.correct.includes(i));
    const keep = new Set(right.slice(0, SIMPLIFIED_OPTIONS));
    for (const i of indexes) if (keep.size < SIMPLIFIED_OPTIONS && !keep.has(i)) keep.add(i);
    indexes = indexes.filter((i) => keep.has(i));
  }
  return {
    options: indexes.map((source) => ({ text: e.options[source] ?? '', source })),
    correct: indexes.flatMap((source, printed) => (e.correct.includes(source) ? [printed] : [])),
  };
}

export function buildVersion(
  paper: TestPaper,
  options: { row: Row; simplified: boolean },
): PaperVersion {
  const { row, simplified } = options;
  let number = 0;
  let maxPoints = 0;
  const sections: VersionSection[] = paper.sections.map((s) => ({
    id: s.id,
    title: s.title,
    instructions: s.instructions,
    exercises: s.exercises
      .filter((e) => !(simplified && e.omitInSimplified))
      .map((exercise) => {
        number++;
        maxPoints += exercise.points;
        const seedA = hash(`${paper.seed}:${exercise.id}:A`);
        const seedB = hash(`${paper.seed}:${exercise.id}:B`);
        const seed = row === 'A' ? seedA : seedB;
        const v: VersionExercise = {
          exercise,
          number,
          choice: null,
          statementOrder: [],
          rightOrder: [],
          shownOrder: [],
          wordBank: [],
          hint: simplified ? exercise.simplifiedHint.trim() : '',
        };
        switch (exercise.kind) {
          case 'choice':
            v.choice = versionChoice(exercise, row, simplified, seed);
            break;
          case 'true_false': {
            const ids = exercise.statements.map((x) => x.id);
            v.statementOrder = row === 'A' ? ids : shuffledApart(ids, seed, ids);
            break;
          }
          case 'match': {
            const ids = exercise.pairs.map((p) => p.id);
            // Even row A mixes the right column, or the answer would be «in line».
            const a = shuffledApart(ids, seedA, ids);
            v.rightOrder = row === 'A' ? a : shuffledApart(ids, seedB, a);
            break;
          }
          case 'order': {
            const ids = exercise.items.map((x) => x.id);
            const a = shuffledApart(ids, seedA, ids);
            v.shownOrder = row === 'A' ? a : shuffledApart(ids, seedB, a);
            break;
          }
          case 'fill':
            if (exercise.wordBank || simplified) {
              const words = [
                ...blanksOf(exercise).map((b) => b[0] ?? ''),
                ...(simplified ? [] : exercise.distractors),
              ].filter(Boolean);
              v.wordBank = shuffled(words, seed);
            }
            break;
          default:
            break;
        }
        return v;
      }),
  }));
  return {
    row,
    simplified,
    header: paper.header,
    layout: paper.layout,
    sections: sections.filter((s) => s.exercises.length > 0 || !simplified),
    maxPoints: roundPoints(maxPoints),
  };
}

export function versionExercises(version: PaperVersion): VersionExercise[] {
  return version.sections.flatMap((s) => s.exercises);
}

/** «Fila A», «Fila B, semplificata»: the name of a version on the screen and in the key. */
export function versionName(v: { row: Row; simplified: boolean }): string {
  return `Fila ${v.row}${v.simplified ? ', semplificata' : ''}`;
}
