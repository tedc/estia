import { readFileSync } from 'node:fs';
import * as contracts from '@registro/contracts';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { fakeDeck } from './fake-decks';
import {
  emptyDeck,
  emptySlide,
  fromFile,
  LESSON_CARD_FIELD_TYPES,
  LESSON_DECK_FORMAT,
  LESSON_DECK_KINDS,
  LESSON_GAME_KINDS,
  LESSON_GAME_TONES,
  LESSON_IMAGE_BASES,
  LESSON_IMAGE_LICENCES,
  LESSON_IMAGE_ORIGINS,
  LESSON_IMAGE_PICKERS,
  LESSON_IMAGE_SOURCES,
  LESSON_PAUSE_KINDS,
  LESSON_SLIDE_MOVES,
  LESSON_TIMELINE_ROWS,
  type LessonDeck,
  migrate,
  nextSlideId,
  toFile,
} from './index';
import { sampleDeck } from './sample';

const decks = (): LessonDeck[] => [
  sampleDeck(),
  emptyDeck(),
  ...Array.from({ length: 40 }, (_, i) => fakeDeck(i + 1)),
];

describe('file v1', () => {
  it('gives back the same presentation it wrote', () => {
    for (const deck of decks()) {
      const read = fromFile(toFile(deck));
      expect(read).toEqual({ ok: true, deck, warnings: [] });
    }
  });

  it('writes indented JSON with one newline at the end', () => {
    const file = toFile(sampleDeck());
    expect(file.startsWith('{\n  "format": 1,')).toBe(true);
    expect(file.endsWith('}\n')).toBe(true);
  });

  it('refuses a newer format with a clear message', () => {
    const read = fromFile({ ...sampleDeck(), format: 2 });
    expect(read).toEqual({
      ok: false,
      error:
        'Questo file è del formato 2, più nuovo di quello che questa versione di «Lezioni» sa leggere (1): aggiorna lo strumento.',
    });
  });

  it('refuses an unknown or missing format, and what is not JSON', () => {
    const { format: _, ...noFormat } = sampleDeck();
    expect(fromFile(noFormat)).toEqual({
      ok: false,
      error: 'Non è un file di «Lezioni»: manca il numero del formato (format).',
    });
    expect(fromFile({ ...sampleDeck(), format: 'uno' })).toEqual({
      ok: false,
      error: 'Il formato "uno" non è un formato di «Lezioni».',
    });
    expect(fromFile({ ...sampleDeck(), format: 0.5 }).ok).toBe(false);
    expect(fromFile('{ non è json')).toEqual({ ok: false, error: 'Il file non è un JSON valido.' });
    expect(fromFile(null).ok).toBe(false);
    expect(fromFile([]).ok).toBe(false);
  });

  it('says where a field is wrong', () => {
    const deck = sampleDeck() as unknown as { slides: { images: { ref: unknown }[] }[] };
    (deck.slides[1]?.images[0] as { ref: unknown }).ref = 42;
    expect(fromFile(deck)).toEqual({
      ok: false,
      error: 'slides[1].images[0].ref: deve essere un testo non vuoto.',
    });
  });

  it('gives stable ids to slides without one, the same at every reading', () => {
    const file = {
      format: 1,
      slides: [{ title: 'Apertura' }, { id: '', title: 'Contesto' }, { id: 's1', title: 'Opera' }],
    };
    const first = fromFile(structuredClone(file));
    const second = fromFile(structuredClone(file));
    if (!first.ok || !second.ok) throw new Error('should read');
    const ids = first.deck.slides.map((s) => s.id);
    expect(ids[2]).toBe('s1');
    expect(new Set(ids).size).toBe(3);
    expect(second.deck.slides.map((s) => s.id)).toEqual(ids);
    expect(first.warnings).toEqual(['2 slide senza id: hanno ricevuto un id stabile.']);
    // Moving a slide keeps its id: the id comes from the title.
    const moved = fromFile({ format: 1, slides: [file.slides[1], file.slides[0]] });
    if (!moved.ok) throw new Error('should read');
    expect(moved.deck.slides.map((s) => s.id)).toEqual([ids[1], ids[0]]);
    // Two slides with the same title still get two ids.
    const twins = fromFile({ format: 1, slides: [{ title: 'A' }, { title: 'A' }] });
    if (!twins.ok) throw new Error('should read');
    expect(new Set(twins.deck.slides.map((s) => s.id)).size).toBe(2);
  });

  it('refuses two slides with the same id', () => {
    const deck = { ...emptyDeck(), slides: [emptySlide('a'), emptySlide('a')] };
    expect(fromFile(deck)).toEqual({
      ok: false,
      error: "slides[1].id: «a» è già l'id di un'altra slide.",
    });
  });

  it('fills what is missing with the careful default', () => {
    const read = fromFile({
      format: 1,
      slides: [{ id: 'x', images: [{ source: 'commons', ref: 'A.jpg' }] }],
    });
    if (!read.ok) throw new Error(read.error);
    expect(read.deck.kind).toBe('lesson');
    expect(read.deck.preset).toBe('generic');
    expect(read.deck.slides[0]?.notes).toEqual(emptySlide('x').notes);
    expect(read.deck.slides[0]?.images[0]).toMatchObject({ licence: 'unknown', basis: 'none' });
  });

  it('tolerates values it does not know, and keeps them', () => {
    const deck = {
      ...emptyDeck(),
      kind: 'field_trip',
      slides: [{ ...emptySlide('s1'), move: 'dance' }],
    };
    const read = fromFile(toFile(deck));
    expect(read.ok && read.deck.kind).toBe('field_trip');
    expect(read.ok && read.deck.slides[0]?.move).toBe('dance');
  });

  it('drops a game of a kind it does not know, with a warning', () => {
    const read = fromFile({ format: 1, slides: [{ id: 's1', game: { kind: 'escape_room' } }] });
    expect(read).toMatchObject({
      ok: true,
      warnings: [
        'Slide 1: il gioco «escape_room» non si conosce in questa versione ed è stato tolto.',
      ],
    });
    expect(read.ok && read.deck.slides[0]?.game).toBeNull();
  });

  it('drops keys it does not know', () => {
    const read = fromFile({ ...sampleDeck(), secret: 'x' });
    expect(read.ok && 'secret' in read.deck).toBe(false);
  });

  it('reads the example of docs/formats/lezioni.md without warnings', () => {
    const doc = readFileSync(new URL('../../../docs/formats/lezioni.md', import.meta.url), 'utf8');
    const json = /```json\n([\s\S]*?)\n```/.exec(doc)?.[1];
    const read = fromFile(json);
    expect(read).toMatchObject({ ok: true, warnings: [] });
    if (!read.ok) return;
    const sample = sampleDeck();
    expect(read.deck.title).toBe(sample.title);
    expect(read.deck.slides.map((s) => s.id)).toEqual(sample.slides.map((s) => s.id));
    expect(read.deck.slides[1]?.images[0]).toMatchObject({
      licence: 'public_domain',
      basis: 'licence',
      pickedBy: null,
    });
  });

  it('gives a new slide an id never used', () => {
    expect(nextSlideId(sampleDeck())).toBe('s3');
    expect(nextSlideId({ slides: [emptySlide('s2')] })).toBe('s3');
  });
});

/** Files that are wrong in one place each: both readers must refuse them. */
function brokenFiles(): unknown[] {
  const base = () => structuredClone(sampleDeck()) as unknown as Record<string, unknown>;
  const slide = (d: Record<string, unknown>, i = 1) =>
    (d.slides as Record<string, unknown>[])[i] as Record<string, unknown>;
  const edits: ((d: Record<string, unknown>) => void)[] = [
    (d) => {
      d.title = 3;
    },
    (d) => {
      d.kind = '';
    },
    (d) => {
      d.year = 1.5;
    },
    (d) => {
      d.basedOn = 0;
    },
    (d) => {
      d.deckId = null;
    },
    (d) => {
      d.slides = {};
    },
    (d) => {
      slide(d).id = 'con spazi';
    },
    (d) => {
      slide(d).minutes = -1;
    },
    (d) => {
      slide(d).hidden = 'no';
    },
    (d) => {
      slide(d).keyPoints = [1];
    },
    (d) => {
      slide(d).notes = null;
    },
    (d) => {
      slide(d).card = { fields: {} };
    },
    (d) => {
      slide(d).card = { template: 'scheda', fields: { a: 1 } };
    },
    (d) => {
      slide(d).images = [{ source: 'url' }];
    },
    (d) => {
      slide(d).pause = { kind: 'closed', correct: -1 };
    },
    (d) => {
      slide(d).game = { kind: 'points', points: [{ x: 120, y: 0 }] };
    },
    (d) => {
      slide(d).resources = [{ title: 'Senza indirizzo' }];
    },
    (d) => {
      (slide(d).notes as Record<string, unknown>).private = { questions: [{ q: 1 }] };
    },
  ];
  return edits.map((edit) => {
    const d = base();
    edit(d);
    return d;
  });
}

describe('the zod of packages/contracts reads like fromFile', () => {
  it('has the same lists, in the same order', () => {
    expect(contracts.LESSON_DECK_FORMAT).toBe(LESSON_DECK_FORMAT);
    expect(contracts.LESSON_DECK_KINDS).toEqual(LESSON_DECK_KINDS);
    expect(contracts.LESSON_SLIDE_MOVES).toEqual(LESSON_SLIDE_MOVES);
    expect(contracts.LESSON_IMAGE_SOURCES).toEqual(LESSON_IMAGE_SOURCES);
    expect(contracts.LESSON_IMAGE_LICENCES).toEqual(LESSON_IMAGE_LICENCES);
    expect(contracts.LESSON_IMAGE_BASES).toEqual(LESSON_IMAGE_BASES);
    expect(contracts.LESSON_IMAGE_ORIGINS).toEqual(LESSON_IMAGE_ORIGINS);
    expect(contracts.LESSON_IMAGE_PICKERS).toEqual(LESSON_IMAGE_PICKERS);
    expect(contracts.LESSON_PAUSE_KINDS).toEqual(LESSON_PAUSE_KINDS);
    expect(contracts.LESSON_GAME_KINDS).toEqual(LESSON_GAME_KINDS);
    expect(contracts.LESSON_GAME_TONES).toEqual(LESSON_GAME_TONES);
    expect(contracts.LESSON_TIMELINE_ROWS).toEqual(LESSON_TIMELINE_ROWS);
    expect(contracts.LESSON_CARD_FIELD_TYPES).toEqual(LESSON_CARD_FIELD_TYPES);
  });

  it('accepts the same invented presentations, and reads them the same', () => {
    const partial = [
      { format: 1 },
      { format: 1, slides: [{ id: 'a' }] },
      { format: 1, slides: [{ id: 'a', images: [{ source: 'commons', ref: 'A.jpg' }] }] },
      { format: 1, slides: [{ id: 'a', notes: { private: {} } }] },
      { format: 1, slides: [{ id: 'a', game: { kind: 'cards' } }] },
      { format: 1, slides: [{ title: 'Senza id' }], extra: true },
    ];
    for (const file of [...decks(), ...partial]) {
      const read = fromFile(structuredClone(file));
      const migrated = migrate(structuredClone(file));
      if (!migrated.ok) throw new Error(migrated.error);
      const zod = contracts.LessonDeckSchema.safeParse(migrated.data);
      expect(zod.success, JSON.stringify(file)).toBe(true);
      expect(read.ok).toBe(true);
      if (read.ok && zod.success) expect(zod.data).toEqual(read.deck);
    }
  });

  it('refuses the same broken files', () => {
    const broken = [
      ...brokenFiles(),
      { ...emptyDeck(), slides: [emptySlide('a'), emptySlide('a')] },
    ];
    for (const file of broken) {
      expect(fromFile(structuredClone(file)).ok, JSON.stringify(file)).toBe(false);
      expect(contracts.LessonDeckSchema.safeParse(file).success, JSON.stringify(file)).toBe(false);
    }
  });

  it('infers a type that is a LessonDeck', () => {
    expectTypeOf<contracts.LessonDeckContent>().toExtend<LessonDeck>();
  });
});
