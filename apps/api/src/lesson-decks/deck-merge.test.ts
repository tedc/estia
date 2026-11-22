import { describe, expect, it } from 'vitest';
import { canonicalDeck, type DeckObject, mergeDecks } from './deck-merge';

/** An invented deck on Romanesque art: three slides, one image chosen by the teacher. */
function deck(): DeckObject {
  return {
    format: 1,
    title: 'Il Romanico',
    thread: 'La chiesa come città di Dio',
    kind: 'lesson',
    slides: [
      { id: 'a1', title: 'Introduzione', text: 'Dopo il Mille.', keyPoints: ['Mille'] },
      {
        id: 'b2',
        title: 'La pianta',
        text: 'Croce latina.',
        images: [{ source: 'commons', ref: 'Pianta.jpg', caption: 'Pianta', pickedBy: 'teacher' }],
      },
      { id: 'c3', title: 'La facciata', text: 'A capanna.' },
    ],
  };
}

const slide = (d: DeckObject, id: string) =>
  (d.slides as DeckObject[]).find((s) => s.id === id) as DeckObject;
const ids = (d: DeckObject) => (d.slides as DeckObject[]).map((s) => s.id);

describe('canonicalDeck (stand-in for LEZ-4)', () => {
  it('sorts keys, drops null, empty strings, false and empty lists, turns \\r\\n into \\n', () => {
    const a = canonicalDeck({
      title: 'Uno\r\nDue',
      format: 1,
      summary: '',
      subject: null,
      hidden: false,
      slides: [{ text: 'x', id: 's', keyPoints: [] }],
    });
    expect(JSON.stringify(a)).toBe(
      '{"format":1,"slides":[{"id":"s","text":"x"}],"title":"Uno\\nDue"}',
    );
  });

  it('gives the same form to a deck with and without its defaults', () => {
    const full = { format: 1, title: 'T', summary: '', slides: [{ id: 'a', hidden: false }] };
    const short = { slides: [{ id: 'a' }], title: 'T', format: 1 };
    expect(JSON.stringify(canonicalDeck(full))).toBe(JSON.stringify(canonicalDeck(short)));
  });
});

describe('mergeDecks (stand-in for LEZ-4)', () => {
  it('joins changes to different slides by itself', () => {
    const base = deck();
    const mine = deck();
    slide(mine, 'a1').text = 'Dopo il Mille, in tutta Europa.';
    const theirs = deck();
    slide(theirs, 'c3').text = 'A capanna, con il rosone.';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(slide(result.deck, 'a1').text).toBe('Dopo il Mille, in tutta Europa.');
    expect(slide(result.deck, 'c3').text).toBe('A capanna, con il rosone.');
  });

  it('joins different fields of the same slide, and of the deck', () => {
    const base = deck();
    const mine = deck();
    slide(mine, 'a1').title = 'Prima del Romanico';
    mine.thread = 'La città di Dio';
    const theirs = deck();
    slide(theirs, 'a1').text = 'Dopo l’anno Mille.';
    theirs.summary = 'Chiese e monasteri';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(slide(result.deck, 'a1')).toMatchObject({
      title: 'Prima del Romanico',
      text: 'Dopo l’anno Mille.',
    });
    expect(result.deck).toMatchObject({ thread: 'La città di Dio', summary: 'Chiese e monasteri' });
  });

  it('calls the same field of the same slide changed by both a conflict', () => {
    const base = deck();
    const mine = deck();
    slide(mine, 'c3').text = 'Mia';
    const theirs = deck();
    slide(theirs, 'c3').text = 'Altra';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([{ slideId: 'c3', field: 'text' }]);
  });

  it('takes the same change made by both without a conflict', () => {
    const base = deck();
    const mine = deck();
    slide(mine, 'c3').text = 'Uguale';
    const theirs = deck();
    slide(theirs, 'c3').text = 'Uguale';
    expect(mergeDecks(base, mine, theirs).conflicts).toEqual([]);
  });

  it('keeps an image chosen by the teacher that the other side never had', () => {
    // 21/09 in arthistory: an image chosen online, an agent's file written before it.
    const base = deck();
    const theirs = deck();
    (slide(theirs, 'c3').images as unknown[]) = [
      { source: 'commons', ref: 'Facciata.jpg', caption: 'Facciata', pickedBy: 'teacher' },
    ];
    const mine = deck();
    slide(mine, 'a1').text = 'Riscritto dall’agente.';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(slide(result.deck, 'c3').images).toHaveLength(1);
    expect(slide(result.deck, 'a1').text).toBe('Riscritto dall’agente.');
  });

  it('calls the removal of an image chosen by the teacher a conflict, not a deletion', () => {
    const base = deck();
    const mine = deck();
    slide(mine, 'b2').images = [];
    const theirs = deck();
    slide(theirs, 'a1').text = 'Altro';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([{ slideId: 'b2', field: 'images' }]);
  });

  it('adds the slides each side added, after the slide they followed', () => {
    const base = deck();
    const mine = deck();
    (mine.slides as DeckObject[]).splice(1, 0, { id: 'm9', title: 'Mia nuova' });
    const theirs = deck();
    (theirs.slides as DeckObject[]).push({ id: 't9', title: 'Altra nuova' });
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(ids(result.deck)).toEqual(['a1', 'm9', 'b2', 'c3', 't9']);
  });

  it('removes a slide one side removed and the other did not touch', () => {
    const base = deck();
    const mine = deck();
    mine.slides = (mine.slides as DeckObject[]).filter((s) => s.id !== 'c3');
    const theirs = deck();
    slide(theirs, 'a1').text = 'Altro';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(ids(result.deck)).toEqual(['a1', 'b2']);
  });

  it('calls a slide removed by one side and changed by the other a conflict', () => {
    const base = deck();
    const mine = deck();
    mine.slides = (mine.slides as DeckObject[]).filter((s) => s.id !== 'c3');
    const theirs = deck();
    slide(theirs, 'c3').text = 'Cambiata';
    expect(mergeDecks(base, mine, theirs).conflicts).toEqual([{ slideId: 'c3', field: 'slide' }]);
  });

  it('never drops a slide holding an image chosen by the teacher', () => {
    const base = deck();
    const mine = deck();
    mine.slides = (mine.slides as DeckObject[]).filter((s) => s.id !== 'b2');
    const theirs = deck();
    expect(mergeDecks(base, mine, theirs).conflicts).toEqual([{ slideId: 'b2', field: 'slide' }]);
  });

  it('follows a new order made by one side', () => {
    const base = deck();
    const mine = deck();
    mine.slides = [...(mine.slides as DeckObject[])].reverse();
    const theirs = deck();
    slide(theirs, 'a1').text = 'Altro';
    const result = mergeDecks(base, mine, theirs);
    expect(result.conflicts).toEqual([]);
    expect(ids(result.deck)).toEqual(['c3', 'b2', 'a1']);
    expect(slide(result.deck, 'a1').text).toBe('Altro');
  });

  it('calls two different new orders a conflict', () => {
    const base = deck();
    const mine = deck();
    mine.slides = [...(mine.slides as DeckObject[])].reverse();
    const theirs = deck();
    const [a, b, c] = theirs.slides as DeckObject[];
    theirs.slides = [b, a, c];
    expect(mergeDecks(base, mine, theirs).conflicts).toEqual([{ slideId: null, field: 'order' }]);
  });
});
