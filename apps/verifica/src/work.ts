import {
  type CorrectedPaper,
  emptyPaper,
  type GradeScale,
  type GradingGrid,
  parseCorrectedPaper,
  parseGrid,
  parsePaper,
  STARTING_LINEAR,
  STARTING_SCALE,
  type TestPaper,
} from '@registro/test-paper';
import type { DocumentSpec } from '@registro/tool-kit';

/**
 * The work of «Verifica», as it goes to the browser, to a file and to Drive: the paper, the way
 * points become a grade, the papers corrected so far. Never a name: a corrected paper is
 * «Elaborato 3»; names come from the register only to send the grades and stay in the page.
 */
export interface AssessmentWork {
  paper: TestPaper;
  grid: GradingGrid;
  /** The teacher's scale, used when no register says the school's. */
  scale: GradeScale;
  corrections: CorrectedPaper[];
}

export function emptyWork(seed = 1): AssessmentWork {
  return {
    paper: emptyPaper(seed),
    grid: { ...STARTING_LINEAR },
    scale: { ...STARTING_SCALE },
    corrections: [],
  };
}

function parseScale(v: unknown): GradeScale | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Record<string, unknown>;
  const ok = (x: unknown, min: number, max: number) =>
    typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max;
  if (
    !ok(s.min, 0, 100) ||
    !ok(s.max, 0, 100) ||
    !ok(s.plusValue, 0, 0.5) ||
    !ok(s.minusValue, 0, 0.5)
  )
    return null;
  return {
    min: s.min as number,
    max: s.max as number,
    plusValue: s.plusValue as number,
    minusValue: s.minusValue as number,
  };
}

export function parseWork(data: unknown): AssessmentWork | null {
  if (!data || typeof data !== 'object') return null;
  const w = data as Record<string, unknown>;
  const paper = parsePaper(w.paper);
  const grid = parseGrid(w.grid);
  const scale = parseScale(w.scale);
  if (!paper || !grid || !scale || !Array.isArray(w.corrections)) return null;
  const corrections: CorrectedPaper[] = [];
  for (const c of w.corrections) {
    const parsed = parseCorrectedPaper(c);
    if (!parsed) return null;
    corrections.push(parsed);
  }
  return { paper, grid, scale, corrections };
}

/**
 * Version 1 (TOOL-0) had only a title: it becomes the title of an empty paper. A fresh seed is
 * not needed: the paper has no exercises yet.
 */
export function migrateWork(data: unknown, fromVersion: number): unknown {
  if (fromVersion === 1) {
    const title =
      data && typeof data === 'object' && typeof (data as { title?: unknown }).title === 'string'
        ? (data as { title: string }).title
        : '';
    const work = emptyWork();
    work.paper.header.title = title.slice(0, 200);
    return work;
  }
  return data;
}

export const assessmentFile: DocumentSpec<AssessmentWork> = {
  tool: 'assessment',
  version: 2,
  empty: () => emptyWork(Math.floor(Math.random() * 2 ** 31)),
  parse: parseWork,
  migrate: migrateWork,
};
