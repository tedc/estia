import {
  emptyDeck,
  emptySlide,
  type LessonDeck,
  type Slide,
  sampleDeck,
} from '@registro/lesson-deck';
import { describe, expect, it } from 'vitest';
import {
  duplicateSlide,
  insertSlideAfter,
  linesOf,
  moveSlide,
  moveSlideImage,
  moveSlideTo,
  newImage,
  removeSlideImage,
  restoreSlide,
  updateImage,
  updateSlide,
  withdrawSlide,
} from './edit';

const ids = (deck: LessonDeck) => deck.slides.map((s) => s.id);

function deckOf(...slideIds: string[]): LessonDeck {
  return { ...emptyDeck(), slides: slideIds.map((id) => ({ ...emptySlide(id), title: id })) };
}

describe('the editor changes a presentation and never the one it gets', () => {
  it('adds a slide after the current one, in its section, with a new id', () => {
    const deck = deckOf('s1', 's2', 's3');
    (deck.slides[0] as Slide).section = 'apertura';
    const before = JSON.stringify(deck);
    const { deck: next, id } = insertSlideAfter(deck, 's1');
    expect(ids(next)).toEqual(['s1', id, 's2', 's3']);
    expect(id).toBe('s4');
    expect(next.slides[1]?.section).toBe('apertura');
    expect(JSON.stringify(deck)).toBe(before);
    // Without a current slide it goes at the end; in an empty deck it is the first.
    expect(ids(insertSlideAfter(deck, null).deck)).toEqual(['s1', 's2', 's3', 's4']);
    expect(ids(insertSlideAfter(emptyDeck(), null).deck)).toEqual(['s1']);
  });

  it('duplicates a slide right after it, shown, with all its notes copied apart', () => {
    const deck = sampleDeck();
    const first = deck.slides[0] as Slide;
    first.hidden = true;
    const { deck: next, id } = duplicateSlide(deck, first.id);
    const copy = next.slides[1] as Slide;
    expect(copy.id).toBe(id);
    expect(copy.id).not.toBe(first.id);
    expect(copy.title).toBe(`${first.title} (copia)`);
    expect(copy.hidden).toBe(false);
    expect(copy.notes).toEqual(first.notes);
    copy.notes.private.dates.push('changed');
    expect(first.notes.private.dates).not.toContain('changed');
  });

  it('moves a slide with the keys and to a place, never out of the list', () => {
    const deck = deckOf('a', 'b', 'c');
    expect(ids(moveSlide(deck, 'c', -1))).toEqual(['a', 'c', 'b']);
    expect(ids(moveSlide(deck, 'a', -1))).toEqual(['a', 'b', 'c']);
    expect(ids(moveSlide(deck, 'c', 1))).toEqual(['a', 'b', 'c']);
    expect(ids(moveSlideTo(deck, 'a', 2))).toEqual(['b', 'c', 'a']);
    expect(ids(moveSlideTo(deck, 'c', -5))).toEqual(['c', 'a', 'b']);
    expect(moveSlideTo(deck, 'zzz', 0)).toBe(deck);
  });

  it('withdraws a slide and puts it back at its place, with a new id if the old one was taken', () => {
    const deck = deckOf('s1', 's2', 's3');
    const { deck: without, withdrawn } = withdrawSlide(deck, 's2');
    expect(ids(without)).toEqual(['s1', 's3']);
    expect(withdrawn?.index).toBe(1);
    expect(ids(restoreSlide(without, withdrawn as NonNullable<typeof withdrawn>))).toEqual([
      's1',
      's2',
      's3',
    ]);
    // A slide pasted meanwhile with the id s2: the one put back gets another.
    const added = {
      ...without,
      slides: [...without.slides, { ...emptySlide('s2'), title: 'new' }],
    };
    const back = restoreSlide(added, withdrawn as NonNullable<typeof withdrawn>);
    expect(new Set(ids(back)).size).toBe(back.slides.length);
    expect(back.slides[1]?.title).toBe('s2');
  });

  it('changes one slide only', () => {
    const deck = deckOf('s1', 's2');
    const next = updateSlide(deck, 's2', (s) => ({ ...s, hidden: true }));
    expect(next.slides.map((s) => s.hidden)).toEqual([false, true]);
    expect(deck.slides[1]?.hidden).toBe(false);
  });

  it('reads a list one item per line', () => {
    expect(linesOf('uno\n\n  due  \n')).toEqual(['uno', 'due']);
  });
});

describe('images in the editor', () => {
  it('a new image is the teacher’s and cannot leave the room until it has a licence and a basis', () => {
    expect(newImage()).toMatchObject({ pickedBy: 'teacher', licence: 'unknown', basis: 'none' });
  });

  it('changing the picture marks it chosen by the teacher; a caption does not', () => {
    const agent = { ...newImage(), pickedBy: 'agent', ref: 'https://example.org/a.png' };
    expect(updateImage(agent, { caption: 'Il soggetto' }).pickedBy).toBe('agent');
    expect(updateImage(agent, { ref: 'https://example.org/b.png' }).pickedBy).toBe('teacher');
    expect(updateImage(agent, { source: 'embedded' }).pickedBy).toBe('teacher');
  });

  it('moving or taking away an image keeps the game pointing at the same picture', () => {
    const slide: Slide = {
      ...emptySlide('s1'),
      images: [
        { ...newImage(), caption: 'A' },
        { ...newImage(), caption: 'B' },
        { ...newImage(), caption: 'C' },
      ],
      game: {
        kind: 'cards',
        question: '',
        vote: false,
        cards: [0, 1, 2].map((image) => ({
          image,
          label: '',
          title: '',
          text: '',
          tone: 'neutral',
        })),
      },
    };
    const moved = moveSlideImage(slide, 2, -2);
    expect(moved.images.map((i) => i.caption)).toEqual(['C', 'A', 'B']);
    const cards = (g: Slide['game']) => (g?.kind === 'cards' ? g.cards.map((c) => c.image) : []);
    expect(cards(moved.game).map((k) => (k === null ? null : moved.images[k]?.caption))).toEqual([
      'A',
      'B',
      'C',
    ]);
    const removed = removeSlideImage(slide, 1);
    expect(removed.images.map((i) => i.caption)).toEqual(['A', 'C']);
    expect(cards(removed.game)).toEqual([0, null, 1]);
    expect(moveSlideImage(slide, 0, -1)).toBe(slide);
  });
});
