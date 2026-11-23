/**
 * A written test as the teacher writes it: a header written on the sheet, sections of exercises,
 * points, how the sheet is laid out for every reader (DSA too). Plain data, so it goes to a file
 * as it is: no names of students, ever.
 */

export const EXERCISE_KINDS = [
  'choice',
  'true_false',
  'fill',
  'match',
  'order',
  'open',
  'formula',
] as const;
export type ExerciseKind = (typeof EXERCISE_KINDS)[number];

/** What the teacher sees in the menu «Aggiungi»: Italian names of the kinds. */
export const EXERCISE_KIND_LABELS: Record<ExerciseKind, string> = {
  choice: 'Scelta multipla',
  true_false: 'Vero o falso',
  fill: 'Completa',
  match: 'Collega',
  order: 'Metti in ordine',
  open: 'Domanda aperta',
  formula: 'Formula o calcolo',
};

/** What each exercise has: the prompt, the points, how the simplified version treats it. */
interface ExerciseBase {
  id: string;
  /** The question or the instruction; `$…$` is a formula, `**…**` bold. */
  prompt: string;
  /** Points of the whole exercise; split evenly among its items when it has some. */
  points: number;
  /** Left out of the simplified version (a PEI with minimum objectives, a reduced test). */
  omitInSimplified: boolean;
  /** Shown only in the simplified version, under the prompt: a hint, an example. */
  simplifiedHint: string;
}

export interface ChoiceExercise extends ExerciseBase {
  kind: 'choice';
  options: string[];
  /** Indexes of the right options in `options`. */
  correct: number[];
  /** «Solo le lettere»: the sheet shows the letters to circle, the options are read aloud or on the board. */
  lettersOnly: boolean;
}

export interface TrueFalseStatement {
  id: string;
  text: string;
  answer: boolean;
}
export interface TrueFalseExercise extends ExerciseBase {
  kind: 'true_false';
  statements: TrueFalseStatement[];
}

/** A text with blanks: `[[word]]`, `[[word|other accepted]]`. */
export interface FillExercise extends ExerciseBase {
  kind: 'fill';
  text: string;
  /** Words to choose from, printed in a box: always in the simplified version. */
  wordBank: boolean;
  /** Wrong words added to the box, to choose among. */
  distractors: string[];
}

export interface MatchPair {
  id: string;
  left: string;
  right: string;
}
export interface MatchExercise extends ExerciseBase {
  kind: 'match';
  pairs: MatchPair[];
}

export interface OrderItem {
  id: string;
  text: string;
}
export interface OrderExercise extends ExerciseBase {
  kind: 'order';
  /** In the right order; the sheet shows them shuffled. */
  items: OrderItem[];
}

export const ANSWER_SPACES = ['lines', 'grid', 'blank'] as const;
export type AnswerSpace = (typeof ANSWER_SPACES)[number];

export interface OpenExercise extends ExerciseBase {
  kind: 'open';
  /** Lines (or rows of squares) to answer on. */
  lines: number;
  space: AnswerSpace;
  /** For the teacher's key only: what a full answer says. */
  expected: string;
}

export interface FormulaExercise extends ExerciseBase {
  kind: 'formula';
  /** The formula of the exercise, in the small LaTeX of `formula.ts`. */
  expression: string;
  /** The result, for the teacher's key; a formula too. */
  solution: string;
  lines: number;
  space: AnswerSpace;
}

export type Exercise =
  | ChoiceExercise
  | TrueFalseExercise
  | FillExercise
  | MatchExercise
  | OrderExercise
  | OpenExercise
  | FormulaExercise;

export interface Section {
  id: string;
  title: string;
  instructions: string;
  exercises: Exercise[];
}

/** The header, written on the sheet: what the teacher fills in and what the student fills in. */
export interface PaperHeader {
  title: string;
  school: string;
  subject: string;
  className: string;
  /** ISO date, or empty: «Data» to write by hand. */
  date: string;
  /** Lines for the student: «Nome e cognome», «Classe», «Data». */
  studentLines: boolean;
  /** Printed under the header: time, what can be used. */
  notes: string;
}

export const SHEET_FONTS = ['arial', 'verdana', 'tahoma', 'serif'] as const;
export type SheetFont = (typeof SHEET_FONTS)[number];

/**
 * How the sheet reads. The defaults follow the Dyslexia Style Guide of the British Dyslexia
 * Association: a sans serif, 12-14 pt, line spacing 1.5, a little more space between letters.
 */
export interface SheetLayout {
  font: SheetFont;
  /** Body size in points. */
  sizePt: number;
  lineSpacing: number;
  /** Wider letter and word spacing. */
  wideSpacing: boolean;
  /** The points of each exercise on the sheet. */
  showPoints: boolean;
}

export interface TestPaper {
  header: PaperHeader;
  sections: Section[];
  layout: SheetLayout;
  /** Fixes the order of row B and of the «metti in ordine»: the same paper prints the same. */
  seed: number;
}

export const DEFAULT_LAYOUT: SheetLayout = {
  font: 'arial',
  sizePt: 13,
  lineSpacing: 1.5,
  wideSpacing: true,
  showPoints: true,
};

export function emptyPaper(seed = 1): TestPaper {
  return {
    header: {
      title: '',
      school: '',
      subject: '',
      className: '',
      date: '',
      studentLines: true,
      notes: '',
    },
    sections: [{ id: 's1', title: '', instructions: '', exercises: [] }],
    layout: { ...DEFAULT_LAYOUT },
    seed,
  };
}

/** A new id not used in the paper: `e7`, `s3`, `i12`. */
export function nextId(paper: TestPaper, prefix: 'e' | 's' | 'i'): string {
  let max = 0;
  const see = (id: string) => {
    if (!id.startsWith(prefix)) return;
    const n = Number(id.slice(prefix.length));
    if (Number.isInteger(n) && n > max) max = n;
  };
  for (const s of paper.sections) {
    see(s.id);
    for (const e of s.exercises) {
      see(e.id);
      if (e.kind === 'true_false') for (const x of e.statements) see(x.id);
      if (e.kind === 'match') for (const x of e.pairs) see(x.id);
      if (e.kind === 'order') for (const x of e.items) see(x.id);
    }
  }
  return `${prefix}${max + 1}`;
}

/** A new exercise of a kind, with a starting content the teacher replaces. */
export function newExercise(
  kind: ExerciseKind,
  id: string,
  itemId: (n: number) => string,
): Exercise {
  const base = { id, prompt: '', points: 2, omitInSimplified: false, simplifiedHint: '' };
  switch (kind) {
    case 'choice':
      return { ...base, kind, options: ['', '', '', ''], correct: [0], lettersOnly: false };
    case 'true_false':
      return {
        ...base,
        kind,
        points: 4,
        statements: [0, 1, 2, 3].map((n) => ({ id: itemId(n), text: '', answer: true })),
      };
    case 'fill':
      return { ...base, kind, points: 3, text: '', wordBank: false, distractors: [] };
    case 'match':
      return {
        ...base,
        kind,
        points: 3,
        pairs: [0, 1, 2].map((n) => ({ id: itemId(n), left: '', right: '' })),
      };
    case 'order':
      return {
        ...base,
        kind,
        points: 3,
        items: [0, 1, 2, 3].map((n) => ({ id: itemId(n), text: '' })),
      };
    case 'open':
      return { ...base, kind, points: 4, lines: 5, space: 'lines', expected: '' };
    case 'formula':
      return { ...base, kind, points: 3, expression: '', solution: '', lines: 4, space: 'grid' };
  }
}

/** Every exercise of the paper, in order, with its number on the sheet (1, 2, 3… across sections). */
export function numberedExercises(
  paper: TestPaper,
): { exercise: Exercise; number: number; sectionId: string }[] {
  const out: { exercise: Exercise; number: number; sectionId: string }[] = [];
  for (const s of paper.sections)
    for (const exercise of s.exercises)
      out.push({ exercise, number: out.length + 1, sectionId: s.id });
  return out;
}

/** The letters of options and right-hand items: A, B, C… */
export function letterOf(index: number): string {
  return String.fromCharCode(65 + index);
}

/**
 * The file of «Verifica» (`apps/verifica/src/work.ts`), as the register keeps it in the teacher's
 * drawer (TOOL-48): the same name and version on both sides. Version 3 carries `drawer`, the item
 * and the version a file came from, so a file saved elsewhere comes back to its item.
 */
export const ASSESSMENT_FILE = { tool: 'assessment', version: 3 } as const;

/** The drawer item a work came from and the version it was based on (TOOL-48). */
export interface DrawerOrigin {
  /** The public id of the item, `dwi_…`. */
  itemId: string;
  basedOn: number;
}

/** The same paper with another seed: a duplicate prints its row B and orders differently. */
export function reseedPaper(paper: TestPaper, seed: number): TestPaper {
  return { ...paper, seed };
}
