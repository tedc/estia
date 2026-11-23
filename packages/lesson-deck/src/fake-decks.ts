import {
  type ImageRef,
  LESSON_IMAGE_BASES,
  LESSON_IMAGE_LICENCES,
  LESSON_IMAGE_ORIGINS,
  LESSON_IMAGE_SOURCES,
  LESSON_SLIDE_MOVES,
  type LessonDeck,
  type Slide,
  type SlideGame,
} from './model';

/**
 * Invented presentations for the tests, with every field full: a seed gives always the same one. Not
 * exported by the package. Values outside the lists (a newer writer) appear on purpose.
 */
export function fakeDeck(seed: number): LessonDeck {
  let state = seed * 2654435761 + 1;
  const rand = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 2 ** 32;
  };
  const pick = <T>(values: readonly T[]): T => values[Math.floor(rand() * values.length)] as T;
  const words = ['acqua', 'luce', 'forma', 'tempo', 'piazza', 'colore', 'ponte', 'numero'];
  const phrase = (n = 4) => Array.from({ length: n }, () => pick(words)).join(' ');

  const image = (): ImageRef => ({
    source: pick([...LESSON_IMAGE_SOURCES, 'hologram']),
    ref: `rif-${phrase(1)}-${Math.floor(rand() * 1000)}`,
    caption: phrase(),
    pickedBy: pick(['teacher', 'agent', null]),
    licence: pick([...LESSON_IMAGE_LICENCES, 'cc_by_nc_42']),
    basis: pick([...LESSON_IMAGE_BASES, 'treaty']),
    origin: pick([...LESSON_IMAGE_ORIGINS, null]),
    author: phrase(2),
    attribution: phrase(3),
    citation: phrase(3),
  });

  const game = (): SlideGame | null => {
    const kind = pick(['cards', 'timeline', 'points', null] as const);
    if (kind === 'cards') {
      return {
        kind,
        question: phrase(),
        vote: rand() > 0.5,
        cards: [0, 1].map((i) => ({
          image: i,
          label: phrase(1),
          title: phrase(2),
          text: phrase(),
          tone: pick(['neutral', 'orange', 'gold', 'green', 'violet']),
        })),
      };
    }
    if (kind === 'timeline') {
      return {
        kind,
        question: phrase(),
        stops: [0, 1, 2].map((i) => ({
          year: `${1400 + i * 50}`,
          title: phrase(2),
          text: phrase(),
          image: pick([0, 1, 2, null]),
          row: pick(['above', 'below', null]),
        })),
      };
    }
    if (kind === 'points') {
      return {
        kind,
        question: phrase(),
        points: [0, 1].map(() => ({
          x: Math.round(rand() * 100),
          y: Math.round(rand() * 100),
          title: phrase(1),
          text: phrase(),
        })),
      };
    }
    return null;
  };

  const slide = (i: number): Slide => ({
    id: `s${i + 1}`,
    section: pick(['apertura', 'contesto', 'opera', 'oggi']),
    title: phrase(3),
    move: pick([...LESSON_SLIDE_MOVES, 'dance', null]),
    minutes: pick([null, 2, 5, 7.5]),
    hidden: rand() > 0.8,
    text: phrase(12),
    keyPoints: [phrase(), phrase()],
    card: { template: pick(['opera', 'scheda']), fields: { title: phrase(2), date: '1504' } },
    images: [image(), image(), image()],
    deferCaption: rand() > 0.6,
    otherSubjects: phrase(),
    today: phrase(),
    resources: [{ title: phrase(2), url: 'https://example.org/risorsa' }],
    pause: {
      kind: pick(['closed', 'open', 'oral']),
      question: phrase(),
      options: [phrase(1), phrase(1), phrase(1)],
      correct: pick([0, 1, 2, null]),
      answer: phrase(),
      competence: pick(['LESSICO', null]),
    },
    game: game(),
    notes: {
      study: `studio ${phrase(20)}`,
      private: {
        direction: `regia ${phrase()}`,
        spoken: `parlato ${phrase(8)}`,
        questions: [{ q: phrase(), a: phrase() }],
        dates: ['1504'],
        further: [phrase()],
        links: [phrase()],
      },
      pages: 'pagine 10-12',
    },
  });

  const deck: LessonDeck = {
    format: 1,
    title: phrase(3),
    summary: phrase(10),
    thread: phrase(8),
    kind: pick(['lesson', 'rapid', 'field_trip']),
    subject: pick(['Storia dell’arte', 'Scienze', null]),
    schoolLevel: pick(['secondaria-secondo-grado', null]),
    year: pick([1, 3, 5, null]),
    pages: pick(['pagine 1-20', null]),
    homework: phrase(6),
    preset: pick(['generic', 'storia-arte']),
    slides: Array.from({ length: 2 + Math.floor(rand() * 6) }, (_, i) => slide(i)),
  };
  if (rand() > 0.5) {
    deck.deckId = `deck-${Math.floor(rand() * 1e6)}`;
    deck.basedOn = 1 + Math.floor(rand() * 9);
  }
  return deck;
}
