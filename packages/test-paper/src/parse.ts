import type { CorrectedPaper, ExerciseAnswer } from './correction';
import { GRADE_STEPS, type GradingGrid } from './grading';
import {
  ANSWER_SPACES,
  DEFAULT_LAYOUT,
  type DrawerOrigin,
  EXERCISE_KINDS,
  type Exercise,
  type PaperHeader,
  type Section,
  SHEET_FONTS,
  type SheetLayout,
  type TestPaper,
} from './model';

/**
 * Reading a paper from a file someone may have edited by hand: every field checked, unknown
 * fields dropped. Null when it is not a paper; never throws.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 5000): string | null =>
  typeof v === 'string' && v.length <= max ? v : null;
const num = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
const id = (v: unknown): string | null =>
  typeof v === 'string' && /^[a-z]{1,3}\d{1,6}$/.test(v) ? v : null;

function list<T>(v: unknown, max: number, each: (x: unknown) => T | null): T[] | null {
  if (!Array.isArray(v) || v.length > max) return null;
  const out: T[] = [];
  for (const x of v) {
    const item = each(x);
    if (item === null) return null;
    out.push(item);
  }
  return out;
}

function parseExercise(v: unknown): Exercise | null {
  if (!isObj(v)) return null;
  const kind = EXERCISE_KINDS.find((k) => k === v.kind);
  const base = {
    id: id(v.id),
    prompt: str(v.prompt),
    points: num(v.points, 0, 1000),
    omitInSimplified: bool(v.omitInSimplified),
    simplifiedHint: str(v.simplifiedHint, 2000),
  };
  if (!kind || Object.values(base).some((x) => x === null)) return null;
  const b = base as {
    id: string;
    prompt: string;
    points: number;
    omitInSimplified: boolean;
    simplifiedHint: string;
  };
  const items = <T>(x: unknown, each: (o: Obj) => T | null) =>
    list(x, 40, (o) => (isObj(o) ? each(o) : null));
  switch (kind) {
    case 'choice': {
      const options = list(v.options, 10, (o) => str(o, 1000));
      const correct = list(v.correct, 10, (o) => num(o, 0, 9));
      const lettersOnly = bool(v.lettersOnly);
      if (!options || !correct || lettersOnly === null) return null;
      return {
        ...b,
        kind,
        options,
        correct: correct.filter((i) => i < options.length),
        lettersOnly,
      };
    }
    case 'true_false': {
      const statements = items(v.statements, (o) => {
        const sid = id(o.id);
        const text = str(o.text, 1000);
        const answer = bool(o.answer);
        return sid && text !== null && answer !== null ? { id: sid, text, answer } : null;
      });
      return statements ? { ...b, kind, statements } : null;
    }
    case 'fill': {
      const text = str(v.text);
      const wordBank = bool(v.wordBank);
      const distractors = list(v.distractors, 30, (o) => str(o, 200));
      return text !== null && wordBank !== null && distractors
        ? { ...b, kind, text, wordBank, distractors }
        : null;
    }
    case 'match': {
      const pairs = items(v.pairs, (o) => {
        const pid = id(o.id);
        const left = str(o.left, 1000);
        const right = str(o.right, 1000);
        return pid && left !== null && right !== null ? { id: pid, left, right } : null;
      });
      return pairs ? { ...b, kind, pairs } : null;
    }
    case 'order': {
      const its = items(v.items, (o) => {
        const iid = id(o.id);
        const text = str(o.text, 1000);
        return iid && text !== null ? { id: iid, text } : null;
      });
      return its ? { ...b, kind, items: its } : null;
    }
    case 'open':
    case 'formula': {
      const lines = num(v.lines, 0, 60);
      const space = ANSWER_SPACES.find((s) => s === v.space);
      if (lines === null || !space) return null;
      if (kind === 'open') {
        const expected = str(v.expected);
        return expected !== null ? { ...b, kind, lines, space, expected } : null;
      }
      const expression = str(v.expression, 2000);
      const solution = str(v.solution, 2000);
      return expression !== null && solution !== null
        ? { ...b, kind, lines, space, expression, solution }
        : null;
    }
  }
}

function parseHeader(v: unknown): PaperHeader | null {
  if (!isObj(v)) return null;
  const h = {
    title: str(v.title, 200),
    school: str(v.school, 200),
    subject: str(v.subject, 200),
    className: str(v.className, 100),
    date: str(v.date, 10),
    studentLines: bool(v.studentLines),
    notes: str(v.notes, 2000),
  };
  return Object.values(h).some((x) => x === null) ? null : (h as PaperHeader);
}

function parseLayout(v: unknown): SheetLayout {
  // A layout that cannot be read falls back to the readable one: the paper still opens.
  if (!isObj(v)) return { ...DEFAULT_LAYOUT };
  return {
    font: SHEET_FONTS.find((f) => f === v.font) ?? DEFAULT_LAYOUT.font,
    sizePt: num(v.sizePt, 10, 20) ?? DEFAULT_LAYOUT.sizePt,
    lineSpacing: num(v.lineSpacing, 1, 3) ?? DEFAULT_LAYOUT.lineSpacing,
    wideSpacing: bool(v.wideSpacing) ?? DEFAULT_LAYOUT.wideSpacing,
    showPoints: bool(v.showPoints) ?? DEFAULT_LAYOUT.showPoints,
  };
}

export function parsePaper(v: unknown): TestPaper | null {
  if (!isObj(v)) return null;
  const header = parseHeader(v.header);
  const sections = list(v.sections, 30, (s): Section | null => {
    if (!isObj(s)) return null;
    const sid = id(s.id);
    const title = str(s.title, 300);
    const instructions = str(s.instructions);
    const exercises = list(s.exercises, 100, parseExercise);
    return sid && title !== null && instructions !== null && exercises
      ? { id: sid, title, instructions, exercises }
      : null;
  });
  const seed = num(v.seed, 0, 2 ** 32);
  if (!header || !sections || seed === null) return null;
  return { header, sections, layout: parseLayout(v.layout), seed };
}

export function parseGrid(v: unknown): GradingGrid | null {
  if (!isObj(v)) return null;
  if (v.kind === 'bands') {
    const bands = list(v.bands, 20, (b) => {
      if (!isObj(b)) return null;
      const fromPercent = num(b.fromPercent, 0, 100);
      const grade = num(b.grade, 0, 100);
      return fromPercent !== null && grade !== null ? { fromPercent, grade } : null;
    });
    return bands ? { kind: 'bands', bands } : null;
  }
  if (v.kind === 'linear') {
    const minGrade = num(v.minGrade, 0, 100);
    const maxGrade = num(v.maxGrade, 0, 100);
    const passPercent = num(v.passPercent, 0, 100);
    const passGrade = num(v.passGrade, 0, 100);
    const step = GRADE_STEPS.find((s) => s === v.step);
    if (
      minGrade === null ||
      maxGrade === null ||
      passPercent === null ||
      passGrade === null ||
      !step
    )
      return null;
    return { kind: 'linear', minGrade, maxGrade, passPercent, passGrade, step };
  }
  return null;
}

function parseAnswer(v: unknown): ExerciseAnswer | null {
  if (!isObj(v)) return null;
  const record = <T>(x: unknown, each: (y: unknown) => T | null): Record<string, T> | null => {
    if (!isObj(x)) return null;
    const out: Record<string, T> = {};
    for (const [k, y] of Object.entries(x)) {
      const value = each(y);
      if (!id(k) || value === null) return null;
      out[k] = value;
    }
    return out;
  };
  switch (v.kind) {
    case 'choice': {
      const chosen = list(v.chosen, 10, (x) => num(x, 0, 9));
      return chosen ? { kind: 'choice', chosen } : null;
    }
    case 'true_false': {
      const chosen = record(v.chosen, bool);
      return chosen ? { kind: 'true_false', chosen } : null;
    }
    case 'fill': {
      const written = list(v.written, 60, (x) => str(x, 200));
      return written ? { kind: 'fill', written } : null;
    }
    case 'match': {
      const chosen = record(v.chosen, id);
      return chosen ? { kind: 'match', chosen } : null;
    }
    case 'order': {
      const positions = record(v.positions, (x) => num(x, 1, 40));
      return positions ? { kind: 'order', positions } : null;
    }
    default:
      return null;
  }
}

export function parseCorrectedPaper(v: unknown): CorrectedPaper | null {
  if (!isObj(v)) return null;
  const pid = id(v.id);
  const number = num(v.number, 1, 999);
  const row = v.row === 'A' || v.row === 'B' ? v.row : null;
  const simplified = bool(v.simplified);
  if (
    !pid ||
    number === null ||
    !row ||
    simplified === null ||
    !isObj(v.answers) ||
    !isObj(v.manualPoints)
  )
    return null;
  const answers: Record<string, ExerciseAnswer> = {};
  for (const [k, a] of Object.entries(v.answers)) {
    const answer = parseAnswer(a);
    if (!id(k) || !answer) return null;
    answers[k] = answer;
  }
  const manualPoints: Record<string, number> = {};
  for (const [k, p] of Object.entries(v.manualPoints)) {
    const points = num(p, 0, 1000);
    if (!id(k) || points === null) return null;
    manualPoints[k] = points;
  }
  return { id: pid, number, row, simplified, answers, manualPoints };
}

/** The drawer item of a file (`DrawerOrigin`): null when none, `invalid` when it is not one. */
export function parseDrawerOrigin(v: unknown): DrawerOrigin | null | 'invalid' {
  if (v === null || v === undefined) return null;
  if (!isObj(v)) return 'invalid';
  const itemId =
    typeof v.itemId === 'string' && /^dwi_[0-9a-hjkmnp-tv-z]{20}$/.test(v.itemId) ? v.itemId : null;
  const basedOn = typeof v.basedOn === 'number' && Number.isInteger(v.basedOn) ? v.basedOn : 0;
  if (!itemId || basedOn < 1) return 'invalid';
  return { itemId, basedOn };
}
