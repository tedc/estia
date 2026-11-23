import type { LessonDeck, LessonMoveRegister, LessonRules } from '@registro/lesson-deck';

/**
 * The time bar and the rhythm strip of the editor (LEZ-11): how long the lesson is against the measure
 * of its kind, and slide by slide whether the class listens or works. Only the slides shown count, as in
 * `checkDeck`. Everything is said in words too: a colour is never the only sign.
 */

export type TimeState = 'none' | 'short' | 'within' | 'long';

export interface TimeBar {
  minutes: number;
  min: number | null;
  max: number | null;
  state: TimeState;
  /** The bar filled up to the minutes, on a scale up to the larger of the maximum and the minutes. */
  ratio: number;
  /** «38 minuti su 30–55: nei tempi.» */
  words: string;
}

const range = (min: number | null, max: number | null) =>
  min !== null && max !== null
    ? `${min}–${max}`
    : min !== null
      ? `almeno ${min}`
      : max !== null
        ? `al più ${max}`
        : '';

export function timeBar(deck: LessonDeck, rules: LessonRules): TimeBar {
  const shown = deck.slides.filter((s) => !s.hidden);
  const minutes = shown.reduce((sum, s) => sum + (s.minutes ?? 0), 0);
  const measure = rules.measures[deck.kind] ?? rules.measures.lesson;
  const min = measure?.minutesMin ?? null;
  const max = measure?.minutesMax ?? null;
  const state: TimeState =
    min === null && max === null
      ? 'none'
      : min !== null && minutes < min
        ? 'short'
        : max !== null && minutes > max
          ? 'long'
          : 'within';
  const top = Math.max(max ?? min ?? minutes, minutes, 1);
  const total = minutes === 1 ? '1 minuto' : `${minutes} minuti`;
  const words =
    state === 'none'
      ? `${total}.`
      : state === 'within'
        ? `${total} su ${range(min, max)}: nei tempi.`
        : state === 'short'
          ? `${total} su ${range(min, max)}: mancano ${(min as number) - minutes} minuti.`
          : `${total} su ${range(min, max)}: ${minutes - (max as number)} minuti oltre.`;
  return { minutes, min, max, state, ratio: Math.min(1, minutes / top), words };
}

export interface RhythmCell {
  slideId: string;
  /** The place among all slides, from 1, as the list of the editor counts them. */
  position: number;
  title: string;
  minutes: number | null;
  /** The move's name, or «senza mossa». */
  move: string;
  register: LessonMoveRegister | null;
  /** In a run of passive moves longer than the preset allows. */
  overStreak: boolean;
}

export interface Rhythm {
  cells: RhythmCell[];
  /** One sentence per run too long: «Slide 2–4: tre mosse passive di fila…». */
  warnings: string[];
}

const COUNT = ['zero', 'una', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'];

export function rhythmStrip(deck: LessonDeck, rules: LessonRules): Rhythm {
  const cells: RhythmCell[] = [];
  deck.slides.forEach((slide, k) => {
    if (slide.hidden) return;
    const rule = rules.moves.find((m) => m.id === slide.move);
    cells.push({
      slideId: slide.id,
      position: k + 1,
      title: slide.title,
      minutes: slide.minutes,
      move: rule?.label ?? (slide.move ? slide.move : 'senza mossa'),
      register: rule?.register ?? null,
      overStreak: false,
    });
  });
  const limit = rules.limits.maxPassiveStreak;
  const warnings: string[] = [];
  if (limit !== null) {
    let start = 0;
    while (start < cells.length) {
      if (cells[start]?.register !== 'passive') {
        start += 1;
        continue;
      }
      let end = start;
      while (cells[end + 1]?.register === 'passive') end += 1;
      const length = end - start + 1;
      if (length > limit) {
        for (let k = start; k <= end; k += 1) (cells[k] as RhythmCell).overStreak = true;
        const first = (cells[start] as RhythmCell).position;
        const last = (cells[end] as RhythmCell).position;
        warnings.push(
          `Slide ${first}–${last}: ${COUNT[length] ?? length} mosse passive di fila (al più ${limit}): spezza con una domanda o un’attività.`,
        );
      }
      start = end + 1;
    }
  }
  return { cells, warnings };
}
