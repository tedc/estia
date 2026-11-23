import {
  emptySlide,
  type ImageRef,
  type LessonDeck,
  nextSlideId,
  type Slide,
} from '@registro/lesson-deck';

/**
 * The changes of the editor (LEZ-11) as pure functions: every one returns a new presentation and never
 * touches the one it gets, so the browser's copy, the undo of «Ritira» and the tests see the same thing.
 */

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The position of a slide, or -1. */
export function indexOfSlide(deck: LessonDeck, id: string): number {
  return deck.slides.findIndex((s) => s.id === id);
}

/** A new empty slide right after `afterId` (at the end without one), in the section of the one before. */
export function insertSlideAfter(
  deck: LessonDeck,
  afterId: string | null,
): { deck: LessonDeck; id: string } {
  const id = nextSlideId(deck);
  const at = afterId === null ? -1 : indexOfSlide(deck, afterId);
  const slide = emptySlide(id);
  const before = at >= 0 ? deck.slides[at] : deck.slides[deck.slides.length - 1];
  if (before) slide.section = before.section;
  const slides = [...deck.slides];
  slides.splice(at >= 0 ? at + 1 : slides.length, 0, slide);
  return { deck: { ...deck, slides }, id };
}

/** A copy of a slide right after it, with an id of its own; the copy is never hidden. */
export function duplicateSlide(deck: LessonDeck, id: string): { deck: LessonDeck; id: string } {
  const at = indexOfSlide(deck, id);
  const original = deck.slides[at];
  if (!original) return { deck, id };
  const copyId = nextSlideId(deck);
  const copy: Slide = { ...clone(original), id: copyId, hidden: false };
  copy.title = original.title ? `${original.title} (copia)` : '';
  const slides = [...deck.slides];
  slides.splice(at + 1, 0, copy);
  return { deck: { ...deck, slides }, id: copyId };
}

/** Moves a slide to a position (0-based, clamped). */
export function moveSlideTo(deck: LessonDeck, id: string, to: number): LessonDeck {
  const from = indexOfSlide(deck, id);
  if (from < 0) return deck;
  const target = Math.max(0, Math.min(deck.slides.length - 1, to));
  if (target === from) return deck;
  const slides = [...deck.slides];
  const [slide] = slides.splice(from, 1);
  slides.splice(target, 0, slide as Slide);
  return { ...deck, slides };
}

/** Moves a slide up (`-1`) or down (`+1`). */
export function moveSlide(deck: LessonDeck, id: string, delta: number): LessonDeck {
  return moveSlideTo(deck, id, indexOfSlide(deck, id) + delta);
}

/** Changes one slide. */
export function updateSlide(
  deck: LessonDeck,
  id: string,
  change: (slide: Slide) => Slide,
): LessonDeck {
  return { ...deck, slides: deck.slides.map((s) => (s.id === id ? change(s) : s)) };
}

/** A slide taken out, with its place, so «Rimetti» puts it back where it was. */
export interface WithdrawnSlide {
  slide: Slide;
  index: number;
}

/** «Ritira»: the slide leaves the presentation; the editor keeps it to put it back. */
export function withdrawSlide(
  deck: LessonDeck,
  id: string,
): { deck: LessonDeck; withdrawn: WithdrawnSlide | null } {
  const index = indexOfSlide(deck, id);
  const slide = deck.slides[index];
  if (!slide) return { deck, withdrawn: null };
  return {
    deck: { ...deck, slides: deck.slides.filter((s) => s.id !== id) },
    withdrawn: { slide, index },
  };
}

/** Puts a withdrawn slide back at its place; a new id if another slide took its id meanwhile. */
export function restoreSlide(deck: LessonDeck, withdrawn: WithdrawnSlide): LessonDeck {
  const taken = deck.slides.some((s) => s.id === withdrawn.slide.id);
  const slide = taken ? { ...withdrawn.slide, id: nextSlideId(deck) } : withdrawn.slide;
  const slides = [...deck.slides];
  slides.splice(Math.min(withdrawn.index, slides.length), 0, slide);
  return { ...deck, slides };
}

/** A list written one item per line: the empty lines go. */
export function linesOf(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '');
}

/** A new image chosen by the teacher: no licence and no basis yet, so it never leaves the room. */
export function newImage(): ImageRef {
  return {
    source: 'url',
    ref: '',
    caption: '',
    pickedBy: 'teacher',
    licence: 'unknown',
    basis: 'none',
    origin: null,
    author: '',
    attribution: '',
    citation: '',
  };
}

/**
 * Changes an image. When the teacher changes the picture itself (where it is, or the file) the choice is
 * theirs: `pickedBy: 'teacher'`, and a merge never drops it (the rule of 21/09).
 */
export function updateImage(image: ImageRef, patch: Partial<ImageRef>): ImageRef {
  const next = { ...image, ...patch };
  const picked =
    (patch.ref !== undefined && patch.ref !== image.ref) ||
    (patch.source !== undefined && patch.source !== image.source);
  return picked ? { ...next, pickedBy: 'teacher' } : next;
}

/** The game of a slide with its image indices remapped (`null`: the picture is gone). */
function remapGame(slide: Slide, map: (index: number) => number | null): Slide['game'] {
  const game = slide.game;
  if (!game) return game;
  const at = (i: number | null) => (i === null ? null : map(i));
  if (game.kind === 'cards')
    return { ...game, cards: game.cards.map((c) => ({ ...c, image: at(c.image) })) };
  if (game.kind === 'timeline')
    return { ...game, stops: game.stops.map((s) => ({ ...s, image: at(s.image) })) };
  return game;
}

/**
 * An image moved within the slide (the first is the main one, the others the details in order); the
 * cards and stops of a game still show the same picture.
 */
export function moveSlideImage(slide: Slide, from: number, delta: number): Slide {
  const to = from + delta;
  const n = slide.images.length;
  if (from < 0 || from >= n || to < 0 || to >= n) return slide;
  const order = slide.images.map((_, k) => k);
  order.splice(from, 1);
  order.splice(to, 0, from);
  return {
    ...slide,
    images: order.map((k) => slide.images[k] as ImageRef),
    game: remapGame(slide, (i) => {
      const where = order.indexOf(i);
      return where < 0 ? null : where;
    }),
  };
}

/** An image taken away; a card of a game that showed it shows none (the check says so). */
export function removeSlideImage(slide: Slide, index: number): Slide {
  if (index < 0 || index >= slide.images.length) return slide;
  return {
    ...slide,
    images: slide.images.filter((_, k) => k !== index),
    game: remapGame(slide, (i) => (i === index ? null : i > index ? i - 1 : i)),
  };
}
