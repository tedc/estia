import { describe, expect, it } from 'vitest';
import { fakeDeck } from './fake-decks';
import {
  canonicalDeck,
  canonicalJson,
  diffDecks,
  emptyDeck,
  emptySlide,
  type ImageRef,
  type LessonDeck,
  MERGE_CHOICE_LABELS,
  mergeDecks,
  type Slide,
} from './index';

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** The same value with the keys of every object in reverse order. */
function reverseKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(reverseKeys);
  if (v && typeof v === 'object') {
    return Object.fromEntries(
      Object.keys(v)
        .reverse()
        .map((k) => [k, reverseKeys((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

const image = (ref: string, pickedBy: ImageRef['pickedBy'] = null): ImageRef => ({
  source: 'commons',
  ref,
  caption: `Immagine ${ref}`,
  pickedBy,
  licence: 'public_domain',
  basis: 'licence',
  origin: 'commons',
  author: '',
  attribution: '',
  citation: '',
});

const slide = (id: string, title: string, over: Partial<Slide> = {}): Slide => ({
  ...emptySlide(id),
  title,
  text: `Testo di ${title}`,
  ...over,
});

/** An invented lesson of four slides. */
function baseDeck(): LessonDeck {
  return {
    ...emptyDeck(),
    title: 'Il ponte di pietra',
    summary: 'Come si costruisce un arco.',
    thread: 'Il peso diventa spinta.',
    slides: [
      slide('s1', 'Apertura'),
      slide('s2', 'Il cantiere', {
        images: [image('Ponte.jpg'), image('Cantiere.jpg', 'teacher')],
      }),
      slide('s3', 'La chiave di volta'),
      slide('s4', 'Oggi'),
    ],
  };
}

function byId(deck: LessonDeck, id: string): Slide {
  const found = deck.slides.find((s) => s.id === id);
  if (!found) throw new Error(`no slide ${id}`);
  return found;
}

function at(deck: LessonDeck, i: number): Slide {
  const found = deck.slides[i];
  if (!found) throw new Error(`no slide at ${i}`);
  return found;
}

function only<T>(list: T[]): T {
  if (list.length !== 1) throw new Error(`expected one, got ${list.length}`);
  return list[0] as T;
}

describe('canonicalDeck', () => {
  it('sorts keys and drops what is empty, however it is written', () => {
    const a = baseDeck();
    const b = clone(a);
    b.slides[0] = { ...at(b, 0), card: null, pause: null, keyPoints: [], deferCaption: false };
    // The same deck written with its keys in another order, an absent empty field and Windows line ends.
    const reordered = reverseKeys(b) as LessonDeck;
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(reordered)).toBe(canonicalJson(a));
    const crlf = clone(a);
    at(crlf, 0).text = 'Riga uno\r\nRiga due';
    const lf = clone(a);
    at(lf, 0).text = 'Riga uno\nRiga due';
    expect(canonicalJson(crlf)).toBe(canonicalJson(lf));
    expect(Object.keys(canonicalDeck(reordered) as object)).toEqual(
      [...Object.keys(canonicalDeck(reordered) as object)].sort(),
    );
    const text = canonicalJson(a);
    expect(text).not.toContain('null');
    expect(text).not.toContain('""');
    expect(text).not.toContain('[]');
    expect(text).not.toContain('false');
    expect(text).not.toContain('{}');
  });

  it('keeps zero, true and the positions inside a list', () => {
    const deck = baseDeck();
    at(deck, 0).minutes = 0;
    at(deck, 0).hidden = true;
    at(deck, 0).keyPoints = ['', 'secondo'];
    const c = canonicalDeck(deck) as { slides: Record<string, unknown>[] };
    expect(c.slides[0]).toMatchObject({ minutes: 0, hidden: true, keyPoints: ['', 'secondo'] });
  });

  it('leaves the archive id and version out: the same content, the same form', () => {
    const a = baseDeck();
    const b = { ...clone(a), deckId: 'deck-7', basedOn: 3 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
  });

  it('differs as soon as the content does', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const a = fakeDeck(seed);
      const b = clone(a);
      at(b, b.slides.length - 1).notes.study += ' e poi';
      expect(canonicalJson(a)).not.toBe(canonicalJson(b));
      expect(canonicalJson(clone(a))).toBe(canonicalJson(a));
    }
  });
});

describe('diffDecks', () => {
  it('says what changed in words', () => {
    const a = baseDeck();
    const b = clone(a);
    at(b, 2).notes.study = 'Il testo di studio nuovo.';
    b.title = 'Il ponte';
    b.slides.push(slide('s5', 'Verifica'));
    expect(diffDecks(a, b).map((c) => c.label)).toEqual([
      'presentazione · titolo',
      'slide 3 · testo di studio',
      'slide 5 aggiunta',
    ]);
  });

  it('names removed slides by where they were, and moved slides by where they are', () => {
    const a = baseDeck();
    const b = clone(a);
    b.slides = [at(b, 0), at(b, 2), at(b, 1)];
    const labels = diffDecks(a, b).map((c) => c.label);
    expect(labels).toContain('slide 4 tolta');
    expect(labels.filter((l) => l.endsWith('spostata'))).toHaveLength(1);
  });

  it('is empty for two writings of the same deck', () => {
    const a = baseDeck();
    const b = clone(a);
    at(b, 1).text = at(b, 1).text.replace('\n', '\r\n');
    b.deckId = 'deck-1';
    expect(diffDecks(a, b)).toEqual([]);
    for (let seed = 1; seed <= 20; seed += 1)
      expect(diffDecks(fakeDeck(seed), fakeDeck(seed))).toEqual([]);
  });
});

describe('mergeDecks', () => {
  it('merges different slides on its own', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).notes.study = 'Studio scritto in linea.';
    const theirs = clone(base);
    at(theirs, 2).text = 'Testo corretto da un agente.';
    theirs.summary = 'Un sommario nuovo.';
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(byId(deck, 's1').notes.study).toBe('Studio scritto in linea.');
    expect(byId(deck, 's3').text).toBe('Testo corretto da un agente.');
    expect(deck.summary).toBe('Un sommario nuovo.');
  });

  it('merges different fields of the same slide on its own', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).title = 'Apertura in piazza';
    const theirs = clone(base);
    at(theirs, 0).notes.private.spoken = 'Parlato nuovo.';
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(deck.slides[0]).toMatchObject({ title: 'Apertura in piazza' });
    expect(at(deck, 0).notes.private.spoken).toBe('Parlato nuovo.');
  });

  it('takes a change made the same way on both sides without asking', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 1).text = 'Uguale.';
    const theirs = clone(base);
    at(theirs, 1).text = 'Uguale.\r\n'.trimEnd();
    expect(mergeDecks(base, mine, theirs).conflicts).toEqual([]);
  });

  it('the same field of the same slide changed by both is a conflict, with the three choices', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 2).notes.study = 'Il mio studio.';
    const theirs = clone(base);
    at(theirs, 2).notes.study = 'Lo studio dell’agente.';
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toHaveLength(1);
    const c = only(conflicts);
    expect(c).toMatchObject({
      id: 's3:notes.study',
      slideId: 's3',
      field: 'notes.study',
      label: 'slide 3 · testo di studio',
      reason: 'both_changed',
      mine: 'Il mio studio.',
      theirs: 'Lo studio dell’agente.',
      choices: ['mine', 'theirs', 'both'],
      chosen: 'mine',
    });
    expect(MERGE_CHOICE_LABELS).toEqual({
      mine: 'mio',
      theirs: 'l’altro',
      both: 'tutti e due nella regia',
    });
    // Until the teacher chooses, the deck keeps the teacher's own text.
    expect(byId(deck, 's3').notes.study).toBe('Il mio studio.');

    expect(byId(mergeDecks(base, mine, theirs, { [c.id]: 'theirs' }).deck, 's3').notes.study).toBe(
      'Lo studio dell’agente.',
    );
    const both = byId(mergeDecks(base, mine, theirs, { [c.id]: 'both' }).deck, 's3');
    expect(both.notes.study).toBe('Il mio studio.');
    expect(both.notes.private.direction).toContain('Lo studio dell’agente.');
    expect(both.notes.private.direction).toContain('testo di studio');
  });

  it('«tutti e due» joins two lists without repeating', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).keyPoints = ['arco', 'peso'];
    const theirs = clone(base);
    at(theirs, 0).keyPoints = ['peso', 'spinta'];
    const { conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts.map((c) => c.id)).toEqual(['s1:keyPoints']);
    const merged = mergeDecks(base, mine, theirs, { 's1:keyPoints': 'both' }).deck;
    expect(at(merged, 0).keyPoints).toEqual(['arco', 'peso', 'spinta']);
  });

  it('a field that is not text or a list offers only mine and the other', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).minutes = 3;
    const theirs = clone(base);
    at(theirs, 0).minutes = 5;
    const c = only(mergeDecks(base, mine, theirs).conflicts);
    expect(c).toMatchObject({ field: 'minutes', choices: ['mine', 'theirs'] });
    const asked = mergeDecks(base, mine, theirs, { [c.id]: 'both' });
    expect(at(asked.deck, 0).minutes).toBe(3);
  });

  it('a field of the deck changed by both is a conflict too', () => {
    const base = baseDeck();
    const mine = { ...clone(base), title: 'Ponti' };
    const theirs = { ...clone(base), title: 'Archi' };
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      { id: 'deck:title', slideId: null, label: 'presentazione · titolo' },
    ]);
    expect(deck.title).toBe('Ponti');
  });

  it('a teacher-picked image is never dropped: if the other side removed it, it is a conflict', () => {
    const base = baseDeck();
    const mine = clone(base);
    const theirs = clone(base);
    // The agent rewrote the images of the slide and left the teacher's out (the 21/09 incident).
    at(theirs, 1).images = [image('Ponte.jpg'), image('Altro.jpg')];
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      {
        id: 's2:images',
        reason: 'teacher_image_removed',
        choices: ['mine', 'theirs', 'both'],
        chosen: 'both',
      },
    ]);
    const refs = byId(deck, 's2').images.map((i) => i.ref);
    expect(refs).toContain('Cantiere.jpg');
    expect(refs).toContain('Altro.jpg');
    expect(at(mergeDecks(base, mine, theirs, { 's2:images': 'mine' }).deck, 1).images).toEqual(
      at(mine, 1).images,
    );
  });

  it('the rule holds the other way round, and when both sides changed the images', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 1).images = [image('Ponte.jpg')];
    const theirs = clone(base);
    at(theirs, 1).images.push(image('Volta.jpg', 'teacher'));
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      { id: 's2:images', reason: 'teacher_image_removed', chosen: 'both' },
    ]);
    expect(byId(deck, 's2').images.map((i) => i.ref)).toEqual([
      'Ponte.jpg',
      'Cantiere.jpg',
      'Volta.jpg',
    ]);
  });

  it('a teacher image added on one side survives the other side’s untouched images', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).images = [image('Piazza.jpg', 'teacher')];
    const theirs = clone(base);
    at(theirs, 0).text = 'Altro testo.';
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(at(deck, 0).images.map((i) => i.ref)).toEqual(['Piazza.jpg']);
  });

  it('images an agent picked follow the side that changed them', () => {
    const base = baseDeck();
    const mine = clone(base);
    const theirs = clone(base);
    at(theirs, 1).images = [image('Cantiere.jpg', 'teacher')];
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(byId(deck, 's2').images.map((i) => i.ref)).toEqual(['Cantiere.jpg']);
  });

  it('slides added on either side are kept, next to the slide they followed', () => {
    const base = baseDeck();
    const mine = clone(base);
    mine.slides.splice(1, 0, slide('m1', 'Mia'));
    const theirs = clone(base);
    theirs.slides.splice(3, 0, slide('t1', 'Sua'));
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(deck.slides.map((s) => s.id)).toEqual(['s1', 'm1', 's2', 's3', 't1', 's4']);
  });

  it('a slide removed on one side and untouched on the other goes away', () => {
    const base = baseDeck();
    const mine = clone(base);
    const theirs = clone(base);
    theirs.slides = theirs.slides.filter((s) => s.id !== 's3');
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(deck.slides.map((s) => s.id)).toEqual(['s1', 's2', 's4']);
  });

  it('a slide removed on one side and changed on the other is a conflict, kept until chosen', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 2).text = 'Corretto in linea.';
    const theirs = clone(base);
    theirs.slides = theirs.slides.filter((s) => s.id !== 's3');
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      {
        id: 's3:slide',
        reason: 'removed_and_changed',
        label: 'slide 3 · tolta dall’altra parte',
        chosen: 'mine',
      },
    ]);
    expect(byId(deck, 's3').text).toBe('Corretto in linea.');
    const removed = mergeDecks(base, mine, theirs, { 's3:slide': 'theirs' }).deck;
    expect(removed.slides.map((s) => s.id)).toEqual(['s1', 's2', 's4']);
  });

  it('a slide with a teacher image is not removed by the other side on its own', () => {
    const base = baseDeck();
    const mine = clone(base);
    const theirs = clone(base);
    theirs.slides = theirs.slides.filter((s) => s.id !== 's2');
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([{ id: 's2:slide', reason: 'teacher_image_removed' }]);
    expect(byId(deck, 's2')).toBeDefined();
  });

  it('my own removal of a slide the other side changed is a conflict that keeps it', () => {
    const base = baseDeck();
    const mine = clone(base);
    mine.slides = mine.slides.filter((s) => s.id !== 's4');
    const theirs = clone(base);
    at(theirs, 3).today = 'Il ponte nuovo della città.';
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      { id: 's4:slide', chosen: 'theirs', choices: ['mine', 'theirs'] },
    ]);
    expect(byId(deck, 's4').today).toBe('Il ponte nuovo della città.');
    expect(mergeDecks(base, mine, theirs, { 's4:slide': 'mine' }).deck.slides).toHaveLength(3);
  });

  it('moved slides follow the side that moved them, edits included', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).text = 'Nuovo inizio.';
    const theirs = clone(base);
    theirs.slides = [at(theirs, 0), at(theirs, 2), at(theirs, 1), at(theirs, 3)];
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toEqual([]);
    expect(deck.slides.map((s) => s.id)).toEqual(['s1', 's3', 's2', 's4']);
    expect(at(deck, 0).text).toBe('Nuovo inizio.');
  });

  it('the order changed differently on both sides is a conflict', () => {
    const base = baseDeck();
    const mine = clone(base);
    mine.slides.reverse();
    const theirs = clone(base);
    theirs.slides = [at(theirs, 1), at(theirs, 0), at(theirs, 2), at(theirs, 3)];
    const { deck, conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts).toMatchObject([
      { id: 'deck:order', label: 'presentazione · ordine delle slide' },
    ]);
    expect(deck.slides.map((s) => s.id)).toEqual(['s4', 's3', 's2', 's1']);
    const asked = mergeDecks(base, mine, theirs, { 'deck:order': 'theirs' }).deck;
    expect(asked.slides.map((s) => s.id)).toEqual(['s2', 's1', 's3', 's4']);
  });

  it('a slide added on both sides with the same id and different content asks field by field', () => {
    const base = baseDeck();
    const mine = clone(base);
    mine.slides.push(slide('s5', 'Fine', { text: 'Mio' }));
    const theirs = clone(base);
    theirs.slides.push(slide('s5', 'Fine', { text: 'Suo' }));
    const { conflicts } = mergeDecks(base, mine, theirs);
    expect(conflicts.map((c) => c.id)).toEqual(['s5:text']);
  });

  it('with nothing changed on the other side, the merge is my deck', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const base = fakeDeck(seed);
      const mine = fakeDeck(seed + 100);
      const { deck, conflicts } = mergeDecks(base, mine, clone(base));
      expect(conflicts.filter((c) => c.reason !== 'teacher_image_removed')).toEqual([]);
      if (conflicts.length === 0) expect(canonicalJson(deck)).toBe(canonicalJson(mine));
      const same = mergeDecks(base, clone(base), mine);
      if (same.conflicts.length === 0) expect(canonicalJson(same.deck)).toBe(canonicalJson(mine));
    }
  });

  it('never loses a teacher-picked image, whatever the two sides did', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const base = fakeDeck(seed);
      const mine = fakeDeck(seed + 200);
      const theirs = fakeDeck(seed + 400);
      const { deck } = mergeDecks(base, mine, theirs);
      const kept = new Set(
        deck.slides.flatMap((s) => s.images.map((i) => `${s.id}|${i.source}|${i.ref}`)),
      );
      for (const side of [mine, theirs]) {
        for (const s of side.slides) {
          for (const i of s.images) {
            if (i.pickedBy === 'teacher')
              expect(kept.has(`${s.id}|${i.source}|${i.ref}`)).toBe(true);
          }
        }
      }
    }
  });

  it('does not change the three decks it reads', () => {
    const base = baseDeck();
    const mine = clone(base);
    at(mine, 0).text = 'A';
    const theirs = clone(base);
    at(theirs, 0).text = 'B';
    const before = JSON.stringify([base, mine, theirs]);
    mergeDecks(base, mine, theirs, { 's1:text': 'both' });
    expect(JSON.stringify([base, mine, theirs])).toBe(before);
  });
});
