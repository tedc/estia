import type { CardTemplate, LessonDeck, Slide, SlideCard } from './model';
import type { LessonRules } from './presets';
import { type ProjectedImage, projectSlide } from './project';

/**
 * What the page «Stampa» of «Lezioni» prints (plan docs/plans/2026-11-21-lezioni.md §7, LEZ-13): the
 * handout, the outline and the answer sheet. Pure, so the tool, the register and the tests choose the
 * same slides and give the pauses the same numbers as the Regia.
 *
 * - **The handout** is for students: the study text of the slides chosen in the address (`?s=0&s=3`), with
 *   titles, the card (every field, also those the wall does not show) and the images students may see (`projectSlide(…, 'students')`), and the credits at the end.
 *   Never the private notes (direction, spoken text, likely questions), never the textbook pages.
 * - **The outline** is for the teacher: title, section, move and minutes of every slide, with the total.
 * - **The answer sheet** is for the class (phones are forbidden in class: pauses are answered on paper):
 *   only the numbers, with A B C to tick or lines to write, never the questions (they are on the board).
 *
 * Slides are counted among those shown (hidden slides never reach the wall nor the students), as the
 * Regia counts them: slide 0 of the address is the first slide the Regia projects.
 */

/** The slides the Regia projects, in order: hidden ones stay in the file only. */
export function shownSlides(deck: Pick<LessonDeck, 'slides'>): Slide[] {
  return deck.slides.filter((s) => !s.hidden);
}

/**
 * The number of the pause of every slide among `slides` (0: none), counted from 1: the third slide with
 * a pause is «Pausa 3» in the Regia and «3» on the answer sheet. Give it `shownSlides(deck)`.
 */
export function pauseNumbers(slides: readonly Pick<Slide, 'pause'>[]): number[] {
  let n = 0;
  return slides.map((s) => (s.pause ? ++n : 0));
}

/**
 * The slides chosen in the address: the values of `s` (`?s=0&s=3`), indices among the shown slides.
 * No value: every slide (null). Values that are not an index of a shown slide are dropped, the others
 * are kept once and in the order of the lesson, so the same address always prints the same handout.
 */
export function handoutPicks(values: readonly string[], shownCount: number): number[] | null {
  if (values.length === 0) return null;
  const picked = new Set<number>();
  for (const value of values) {
    const text = value.trim();
    if (!/^\d{1,4}$/.test(text)) continue;
    const index = Number(text);
    if (index < shownCount) picked.add(index);
  }
  return [...picked].sort((a, b) => a - b);
}

/** The address part of a choice: `s=0&s=3`; every slide (null) is no part at all. */
export function handoutQuery(picks: readonly number[] | null): string {
  return picks === null ? '' : picks.map((i) => `s=${i}`).join('&');
}

export interface HandoutSlide {
  /** Among the shown slides, as in the address. */
  index: number;
  id: string;
  title: string;
  /** The card as students read it, every field written, in the order of its template. */
  card: HandoutCard | null;
  /** The study text, light Markdown (`notes.study`). */
  study: string;
  /** The images students may see, with their caption (a deferred caption is shown here). */
  images: ProjectedImage[];
  /** Images of the slide left out: a licence or a legal basis is missing, they stay in class. */
  withheld: number;
}

export interface HandoutCard {
  /** The label of the template («Opera»), empty when the rules do not know it. */
  label: string;
  entries: { key: string; label: string; text: string }[];
}

/** The fields written of a card: the template's order and labels, then any key it does not know. */
export function handoutCard(
  card: SlideCard | null,
  templates: readonly CardTemplate[],
): HandoutCard | null {
  if (!card) return null;
  const template = templates.find((t) => t.id === card.template);
  const entries: HandoutCard['entries'] = [];
  const seen = new Set<string>();
  for (const field of template?.fields ?? []) {
    seen.add(field.key);
    const text = (card.fields[field.key] ?? '').trim();
    if (text) entries.push({ key: field.key, label: field.label, text });
  }
  for (const [key, value] of Object.entries(card.fields)) {
    const text = value.trim();
    if (!seen.has(key) && text) entries.push({ key, label: key, text });
  }
  return entries.length > 0 ? { label: template?.label ?? '', entries } : null;
}

/** A line of the credits page: one per image, the same image once with every slide it is on. */
export interface CreditLine {
  caption: string;
  author: string;
  licence: ProjectedImage['licence'];
  attribution: string;
  citation: string;
  source: string;
  ref: string;
  /** Indices of the handout slides showing it (among the shown slides). */
  slides: number[];
}

export interface Handout {
  title: string;
  subject: string | null;
  thread: string;
  slides: HandoutSlide[];
  credits: CreditLine[];
  /** How many images of the chosen slides are left out in all. */
  withheld: number;
}

/**
 * The handout of `deck` on the slides `picks` (null: all). Built from `projectSlide` for students, so it
 * carries nothing a student may not read, plus the study text, which is written for them.
 */
export function handout(
  deck: LessonDeck,
  picks: readonly number[] | null,
  rules: Pick<LessonRules, 'cardTemplates'> = { cardTemplates: [] },
): Handout {
  const shown = shownSlides(deck);
  const chosen = picks === null ? shown.map((_, i) => i) : picks.filter((i) => i < shown.length);
  const slides: HandoutSlide[] = [];
  const credits = new Map<string, CreditLine>();
  let withheld = 0;
  for (const index of chosen) {
    const slide = shown[index];
    if (!slide) continue;
    const projected = projectSlide(slide, 'students');
    const images = (projected?.images ?? []).filter((i): i is ProjectedImage => i.kind === 'image');
    const left = slide.images.length - images.length;
    withheld += left;
    slides.push({
      index,
      id: slide.id,
      title: slide.title,
      card: handoutCard(projected?.card ?? null, rules.cardTemplates),
      study: slide.notes.study,
      images,
      withheld: left,
    });
    for (const image of images) {
      const key = `${image.source}\u0000${image.ref}`;
      const line = credits.get(key);
      if (line) {
        if (!line.slides.includes(index)) line.slides.push(index);
        continue;
      }
      credits.set(key, {
        caption: image.caption,
        author: image.author,
        licence: image.licence,
        attribution: image.attribution,
        citation: image.citation,
        source: image.source,
        ref: image.ref,
        slides: [index],
      });
    }
  }
  return {
    title: deck.title,
    subject: deck.subject,
    thread: deck.thread,
    slides,
    credits: [...credits.values()],
    withheld,
  };
}

export interface OutlineRow {
  /** From 1, among the shown slides. */
  number: number;
  id: string;
  title: string;
  /** The label of the section in the rules, or what the file says. */
  section: string;
  /** The label of the move in the rules, or what the file says; empty when there is none. */
  move: string;
  minutes: number | null;
}

export interface Outline {
  rows: OutlineRow[];
  /** The sum of the minutes written. */
  totalMinutes: number;
  /** How many slides have no minutes (the total says it). */
  withoutMinutes: number;
}

/** The outline of the lesson: every slide shown, with the labels of `rules`. */
export function outline(deck: LessonDeck, rules: Pick<LessonRules, 'sections' | 'moves'>): Outline {
  const rows = shownSlides(deck).map((slide, i) => ({
    number: i + 1,
    id: slide.id,
    title: slide.title,
    section: rules.sections.find((s) => s.id === slide.section)?.label ?? slide.section,
    move: slide.move ? (rules.moves.find((m) => m.id === slide.move)?.label ?? slide.move) : '',
    minutes: slide.minutes,
  }));
  return {
    rows,
    totalMinutes: rows.reduce((sum, r) => sum + (r.minutes ?? 0), 0),
    withoutMinutes: rows.filter((r) => r.minutes === null).length,
  };
}

/** The letters of a closed pause on the sheet: A, B, C… one per option. */
export const ANSWER_LETTERS = 'ABCDEFGH';

/** How many lines an open pause leaves to write. */
export const OPEN_ANSWER_LINES = 3;

export type AnswerSheetRow =
  | { number: number; kind: 'closed'; letters: string[] }
  | { number: number; kind: 'open'; lines: number };

/**
 * The answer sheet: one row per pause, numbered as the Regia numbers it, without the question. A closed
 * pause has its letters to tick; an open one (or a kind this version does not know) has lines to write.
 */
export function answerSheet(deck: Pick<LessonDeck, 'slides'>): AnswerSheetRow[] {
  const shown = shownSlides(deck);
  const numbers = pauseNumbers(shown);
  const rows: AnswerSheetRow[] = [];
  shown.forEach((slide, i) => {
    const pause = slide.pause;
    const number = numbers[i] ?? 0;
    if (!pause || number === 0) return;
    const options = Math.min(pause.options.length, ANSWER_LETTERS.length);
    if (pause.kind === 'closed' && options > 0) {
      rows.push({ number, kind: 'closed', letters: [...ANSWER_LETTERS.slice(0, options)] });
    } else {
      rows.push({ number, kind: 'open', lines: OPEN_ANSWER_LINES });
    }
  });
  return rows;
}
