import { describe, expect, it } from 'vitest';
import { fakeDeck } from './fake-decks';
import {
  answerSheet,
  emptyDeck,
  emptySlide,
  handout,
  handoutPicks,
  handoutQuery,
  type ImageRef,
  type LessonDeck,
  outline,
  pauseNumbers,
  presetRules,
  type Slide,
  type SlidePause,
  sampleDeck,
  shownSlides,
} from './index';

const image = (over: Partial<ImageRef>): ImageRef => ({
  source: 'url',
  ref: 'https://example.org/a.png',
  caption: 'Un disegno inventato',
  pickedBy: null,
  licence: 'public_domain',
  basis: 'licence',
  origin: null,
  author: 'Autore inventato',
  attribution: '',
  citation: 'example.org',
  ...over,
});

const closed: SlidePause = {
  kind: 'closed',
  question: 'Quale delle tre?',
  options: ['una', 'due', 'tre'],
  correct: 1,
  answer: 'La seconda.',
  competence: null,
};
const open: SlidePause = { ...closed, kind: 'open', options: [], correct: null };

function slide(id: string, over: Partial<Slide> = {}): Slide {
  return { ...emptySlide(id), title: `Slide ${id}`, ...over };
}

function deck(slides: Slide[]): LessonDeck {
  return { ...emptyDeck('generic'), title: 'Lezione inventata', slides };
}

/** Every private note and the textbook pages carry a marker that must never be printed. */
function withMarkers(d: LessonDeck): LessonDeck {
  return {
    ...d,
    pages: 'SEGRETO-pagine-lezione',
    slides: d.slides.map((s, i) => ({
      ...s,
      notes: {
        study: s.notes.study,
        pages: `SEGRETO-pagine-${i}`,
        private: {
          direction: `SEGRETO-regia-${i}`,
          spoken: `SEGRETO-parlato-${i}`,
          questions: [{ q: `SEGRETO-domanda-${i}`, a: `SEGRETO-risposta-${i}` }],
          dates: [`SEGRETO-data-${i}`],
          further: [`SEGRETO-approfondimento-${i}`],
          links: [`SEGRETO-collegamento-${i}`],
        },
      },
    })),
  };
}

describe('the handout', () => {
  it('never carries private notes nor textbook pages', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const d = withMarkers(fakeDeck(seed));
      const all = JSON.stringify(handout(d, null));
      expect(all).not.toContain('SEGRETO');
      const some = JSON.stringify(handout(d, [0, 2]));
      expect(some).not.toContain('SEGRETO');
    }
  });

  it('keeps the study text, the title and the images students may see', () => {
    const d = deck([
      slide('a', {
        notes: { ...emptySlide('a').notes, study: 'Il **testo** di studio.' },
        images: [
          image({}),
          image({ ref: 'https://example.org/b.png', licence: 'unknown', basis: 'none' }),
        ],
        deferCaption: true,
      }),
    ]);
    const h = handout(d, null);
    expect(h.slides).toHaveLength(1);
    const first = h.slides[0];
    expect(first?.title).toBe('Slide a');
    expect(first?.study).toBe('Il **testo** di studio.');
    // The image without licence stays in class; a deferred caption is printed.
    expect(first?.images.map((i) => i.ref)).toEqual(['https://example.org/a.png']);
    expect(first?.images[0]?.caption).toBe('Un disegno inventato');
    expect(first?.withheld).toBe(1);
    expect(h.withheld).toBe(1);
  });

  it('prints only the slides chosen in the address, counted among the shown ones', () => {
    const d = deck([slide('a'), slide('b', { hidden: true }), slide('c'), slide('d')]);
    expect(handout(d, null).slides.map((s) => s.id)).toEqual(['a', 'c', 'd']);
    // 0 and 2 among the shown slides: «a» and «d», the hidden «b» does not count.
    expect(handout(d, [0, 2]).slides.map((s) => s.id)).toEqual(['a', 'd']);
    expect(handout(d, []).slides).toEqual([]);
    expect(handout(d, [7]).slides).toEqual([]);
  });

  it('reads the choice of the address once, in order, without what is not a slide', () => {
    expect(handoutPicks([], 4)).toBeNull();
    expect(handoutPicks(['3', '0', '3'], 4)).toEqual([0, 3]);
    expect(handoutPicks(['4', '-1', 'x', '1.5', ' 2 '], 4)).toEqual([2]);
    expect(handoutQuery(null)).toBe('');
    expect(handoutQuery([0, 3])).toBe('s=0&s=3');
    expect(handoutPicks(['0', '3'], 4)).toEqual([0, 3]);
  });

  it('lists every image once in the credits, with the slides showing it', () => {
    const shared = image({
      author: 'Mario Inventato',
      licence: 'cc_by',
      attribution: 'M. I., CC BY',
    });
    const d = deck([
      slide('a', { images: [shared] }),
      slide('b', { images: [shared, image({ ref: 'https://example.org/c.png' })] }),
    ]);
    const { credits } = handout(d, null);
    expect(credits).toHaveLength(2);
    expect(credits[0]).toMatchObject({
      author: 'Mario Inventato',
      licence: 'cc_by',
      attribution: 'M. I., CC BY',
      slides: [0, 1],
    });
    expect(credits[1]?.slides).toEqual([1]);
    // Only the images of the chosen slides.
    expect(handout(d, [0]).credits).toHaveLength(1);
  });
});

describe('the card in the handout', () => {
  it('prints every written field in the order of the template, the unknown ones after', () => {
    const rules = presetRules('storia-arte');
    const d = deck([
      slide('a', {
        card: {
          template: 'opera',
          fields: {
            description: 'Descrive.',
            title: 'Opera inventata',
            author: ' ',
            extra: 'Altro',
          },
        },
      }),
      slide('b', { card: { template: 'opera', fields: { author: '' } } }),
    ]);
    const [a, b] = handout(d, null, rules).slides;
    expect(a?.card).toEqual({
      label: 'Opera',
      entries: [
        { key: 'title', label: 'Titolo', text: 'Opera inventata' },
        { key: 'description', label: 'Descrizione', text: 'Descrive.' },
        { key: 'extra', label: 'extra', text: 'Altro' },
      ],
    });
    expect(b?.card).toBeNull();
    // Without the rules the fields keep their keys.
    expect(handout(d, null).slides[0]?.card?.label).toBe('');
  });
});

describe('the outline', () => {
  it('lists title, section, move and minutes of every shown slide, with the total', () => {
    const rules = presetRules('generic');
    const d = deck([
      slide('a', { section: 'apertura', move: 'ask', minutes: 4 }),
      slide('b', { hidden: true, minutes: 50 }),
      slide('c', { section: 'altro', move: 'new_move', minutes: null }),
      slide('d', { section: 'contenuto', move: null, minutes: 10 }),
    ]);
    const o = outline(d, rules);
    expect(o.rows).toEqual([
      { number: 1, id: 'a', title: 'Slide a', section: 'Apertura', move: 'Domando', minutes: 4 },
      { number: 2, id: 'c', title: 'Slide c', section: 'altro', move: 'new_move', minutes: null },
      { number: 3, id: 'd', title: 'Slide d', section: 'Contenuto', move: '', minutes: 10 },
    ]);
    expect(o.totalMinutes).toBe(14);
    expect(o.withoutMinutes).toBe(1);
  });

  it('sums the example lesson', () => {
    const d = sampleDeck();
    const o = outline(d, presetRules(d.preset));
    expect(o.totalMinutes).toBe(shownSlides(d).reduce((t, s) => t + (s.minutes ?? 0), 0));
  });
});

describe('the answer sheet', () => {
  it('numbers the pauses as the Regia does, without the questions', () => {
    const d = deck([
      slide('a'),
      slide('b', { pause: closed }),
      slide('c', { pause: open, hidden: true }),
      slide('d', { pause: open }),
      slide('e', { pause: { ...closed, options: ['sì', 'no'] } }),
    ]);
    const rows = answerSheet(d);
    expect(rows).toEqual([
      { number: 1, kind: 'closed', letters: ['A', 'B', 'C'] },
      { number: 2, kind: 'open', lines: 3 },
      { number: 3, kind: 'closed', letters: ['A', 'B'] },
    ]);
    // The same numbers the Regia gives, slide by slide among the shown ones.
    const regia = pauseNumbers(shownSlides(d)).filter((n) => n > 0);
    expect(rows.map((r) => r.number)).toEqual(regia);
    expect(JSON.stringify(rows)).not.toContain('Quale delle tre');
  });

  it('gives lines to a closed pause without options and to a kind it does not know', () => {
    const d = deck([
      slide('a', { pause: { ...closed, options: [] } }),
      slide('b', { pause: { ...closed, kind: 'drawing' } }),
    ]);
    expect(answerSheet(d).map((r) => r.kind)).toEqual(['open', 'open']);
  });

  it('agrees with the Regia on every invented lesson', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const d = fakeDeck(seed);
      const numbers = pauseNumbers(shownSlides(d)).filter((n) => n > 0);
      expect(answerSheet(d).map((r) => r.number)).toEqual(numbers);
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    }
  });
});
