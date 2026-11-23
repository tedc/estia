import * as contracts from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { fakeDeck } from './fake-decks';
import {
  emptyDeck,
  emptySlide,
  type ImageRef,
  LESSON_AUDIENCES,
  type LessonDeck,
  presetRules,
  projectDeck,
  projectSlide,
  sampleDeck,
} from './index';

const NOTE_KEYS = ['notes', 'study', 'private', 'pages'];

/** Every key of a JSON value, however deep. */
function keysOf(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const v of value) keysOf(v, out);
  else if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysOf(v, out);
    }
  }
  return out;
}

const image = (over: Partial<ImageRef>): ImageRef => ({
  source: 'attachment',
  ref: 'att_1',
  caption: 'La facciata',
  pickedBy: null,
  licence: 'cc_by',
  basis: 'licence',
  origin: 'commons',
  author: 'Autore inventato',
  attribution: 'Autore inventato, CC BY 4.0',
  citation: 'https://example.org/facciata',
  ...over,
});

const deckWith = (...images: ImageRef[]): LessonDeck => ({
  ...emptyDeck(),
  slides: [{ ...emptySlide('s1'), images }],
});

describe('projection', () => {
  it('never carries a note, not even nested, on many invented presentations', () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const deck = fakeDeck(seed);
      for (const audience of LESSON_AUDIENCES) {
        const json = JSON.parse(JSON.stringify(projectDeck(deck, audience)));
        const keys = keysOf(json);
        for (const key of NOTE_KEYS)
          expect(keys.has(key), `${seed} ${audience} ${key}`).toBe(false);
        const text = JSON.stringify(json);
        expect(text).not.toContain('studio ');
        expect(text).not.toContain('regia ');
        expect(text).not.toContain('parlato ');
        expect(text).not.toContain('pagine 10-12');
      }
    }
  });

  it('leaves out hidden slides', () => {
    const deck = sampleDeck();
    deck.slides[0] = { ...deck.slides[0], hidden: true } as (typeof deck.slides)[0];
    expect(projectDeck(deck, 'wall').slides.map((s) => s.id)).toEqual(['s2']);
    expect(projectSlide(deck.slides[0] as (typeof deck.slides)[0], 'students')).toBeNull();
  });

  it('defers the caption and the attribution on the wall only', () => {
    const deck = deckWith(image({}));
    (deck.slides[0] as { deferCaption: boolean }).deferCaption = true;
    expect(projectDeck(deck, 'wall').slides[0]?.images[0]).toMatchObject({
      kind: 'image',
      caption: '',
      author: '',
      attribution: '',
      citation: '',
    });
    expect(projectDeck(deck, 'students').slides[0]?.images[0]).toMatchObject({
      caption: 'La facciata',
      attribution: 'Autore inventato, CC BY 4.0',
    });
  });

  it('shows families a placeholder for an art. 70-bis image, students the image', () => {
    const deck = deckWith(image({ licence: 'all_rights_reserved', basis: 'art70bis' }));
    expect(projectDeck(deck, 'families').slides[0]?.images).toEqual([
      { kind: 'placeholder', caption: 'La facciata', reason: 'art70bis' },
    ]);
    expect(projectDeck(deck, 'students').slides[0]?.images[0]).toMatchObject({
      kind: 'image',
      ref: 'att_1',
    });
    expect(projectDeck(deck, 'wall').slides[0]?.images[0]).toMatchObject({ kind: 'image' });
  });

  it('keeps an image of unknown licence or no basis on the wall, never outside', () => {
    const risky = [
      image({ licence: 'unknown' }),
      image({ basis: 'none' }),
      image({ licence: 'cc_by_nc_42' }),
      image({ basis: 'treaty' }),
      image({ licence: 'unknown', basis: 'art70bis' }),
    ];
    for (const one of risky) {
      expect(projectDeck(deckWith(one), 'wall').slides[0]?.images).toHaveLength(1);
      expect(projectDeck(deckWith(one), 'students').slides[0]?.images).toEqual([]);
      expect(projectDeck(deckWith(one), 'families').slides[0]?.images).toEqual([]);
    }
    const shown = projectDeck(deckWith(image({ licence: 'cc_by_nc_42' })), 'wall');
    expect(shown.slides[0]?.images[0]).toMatchObject({ licence: 'unknown' });
  });

  it('points the games at the images still there', () => {
    const deck = deckWith(image({ licence: 'unknown' }), image({ ref: 'att_2' }));
    (deck.slides[0] as { game: unknown }).game = {
      kind: 'cards',
      question: '',
      vote: false,
      cards: [
        { image: 0, label: '', title: 'A', text: '', tone: 'neutral' },
        { image: 1, label: '', title: 'B', text: '', tone: 'neutral' },
      ],
    };
    const wall = projectDeck(deck, 'wall').slides[0]?.game;
    const students = projectDeck(deck, 'students').slides[0]?.game;
    expect(wall?.kind === 'cards' && wall.cards.map((c) => c.image)).toEqual([0, 1]);
    expect(students?.kind === 'cards' && students.cards.map((c) => c.image)).toEqual([null, 0]);
  });

  it('draws on the wall only the card fields its template projects, in the template order', () => {
    const deck = sampleDeck();
    const slide = deck.slides[1] as LessonDeck['slides'][number];
    slide.card = {
      template: 'opera',
      fields: {
        description: 'Per la Regia e la dispensa',
        location: 'Firenze',
        author: 'Autore inventato',
        title: 'Opera inventata',
        extra: 'un campo che il modello non conosce',
      },
    };
    const templates = presetRules('storia-arte').cardTemplates;
    const wall = projectSlide(slide, 'wall', { templates });
    expect(wall?.card).toEqual({
      template: 'opera',
      fields: { title: 'Opera inventata', author: 'Autore inventato', location: 'Firenze' },
    });
    expect(Object.keys(wall?.card?.fields ?? {})).toEqual(['title', 'author', 'location']);
    // Students and families read the whole card, as in the handout; without templates nothing changes.
    expect(projectSlide(slide, 'students', { templates })?.card?.fields).toEqual(slide.card.fields);
    expect(projectSlide(slide, 'wall')?.card?.fields).toEqual(slide.card.fields);
    // A template the Regia does not know: the wall draws nothing of the card rather than guess.
    slide.card.template = 'sconosciuto';
    expect(projectSlide(slide, 'wall', { templates })?.card).toEqual({
      template: 'sconosciuto',
      fields: {},
    });
    expect(
      projectDeck({ ...deck, slides: [slide] }, 'wall', { templates }).slides[0]?.card?.fields,
    ).toEqual({});
  });

  it('does not change the presentation it projects', () => {
    const deck = fakeDeck(7);
    const before = structuredClone(deck);
    for (const audience of LESSON_AUDIENCES) projectDeck(deck, audience);
    expect(deck).toEqual(before);
  });
});

describe('ProjectedDeckSchema', () => {
  it('has the same audiences', () => {
    expect(contracts.LESSON_AUDIENCES).toEqual(LESSON_AUDIENCES);
  });

  it('accepts every projection', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      for (const audience of LESSON_AUDIENCES) {
        const projected = projectDeck(fakeDeck(seed), audience);
        const parsed = contracts.ProjectedDeckSchema.safeParse(projected);
        expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
        if (parsed.success) expect(parsed.data).toEqual(projected);
      }
    }
  });

  it('fails on a field more, at any depth', () => {
    const projected = projectDeck(sampleDeck(), 'students');
    const withNotes = structuredClone(projected) as unknown as { notes: unknown };
    withNotes.notes = {};
    expect(contracts.ProjectedDeckSchema.safeParse(withNotes).success).toBe(false);
    const slideNotes = structuredClone(projected);
    (slideNotes.slides[0] as unknown as Record<string, unknown>).notes = { study: 'x' };
    expect(contracts.ProjectedDeckSchema.safeParse(slideNotes).success).toBe(false);
    const imagePages = structuredClone(projected);
    (imagePages.slides[1]?.images[0] as unknown as Record<string, unknown>).pages = 'p. 3';
    expect(contracts.ProjectedDeckSchema.safeParse(imagePages).success).toBe(false);
    const pausePrivate = structuredClone(projected);
    (pausePrivate.slides[1]?.pause as unknown as Record<string, unknown>).private = 'x';
    expect(contracts.ProjectedDeckSchema.safeParse(pausePrivate).success).toBe(false);
  });
});
