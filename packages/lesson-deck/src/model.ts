/**
 * A presentation of «Lezioni» (plan docs/plans/2026-11-21-lezioni.md §4): slides with what goes on the
 * wall, what the teacher studies while teaching and what only the teacher reads. Plain data, so it goes to
 * a file as it is: no names of students, ever.
 *
 * Enumerations are `as const` lists: a value is added at the end, never renamed. A reader tolerates a value
 * it does not know (a newer tool wrote it): the field keeps it as a string and the rules treat it as the
 * most careful known value (an unknown licence is `unknown`, an unknown basis is `none`).
 */

/** A known value of a list, or any other string a newer writer put there. */
export type Open<T extends string> = T | (string & Record<never, never>);

/** The format of the file this package writes and reads (`file.ts`). */
export const LESSON_DECK_FORMAT = 1;

/** `rapid`: a short lesson (15–30 minutes) that scrolls as one page on the board. */
export const LESSON_DECK_KINDS = ['lesson', 'rapid'] as const;
export type LessonDeckKind = (typeof LESSON_DECK_KINDS)[number];

/**
 * The «move» of a slide: what the class is asked to do. Names, hints and whether a move is passive or
 * active are rules of the preset (LEZ-3), not of the file.
 */
export const LESSON_SLIDE_MOVES = [
  'explain',
  'ask',
  'compare',
  'observe',
  'video',
  'activity',
  'change_of_pace',
  'check',
] as const;
export type LessonSlideMove = (typeof LESSON_SLIDE_MOVES)[number];

/** Where an image comes from; `embedded` (a data URL in the file) only in files used without the register. */
export const LESSON_IMAGE_SOURCES = ['attachment', 'commons', 'url', 'embedded'] as const;
export type LessonImageSource = (typeof LESSON_IMAGE_SOURCES)[number];

export const LESSON_IMAGE_LICENCES = [
  'public_domain',
  'cc0',
  'cc_by',
  'cc_by_sa',
  'own',
  'all_rights_reserved',
  'unknown',
] as const;
export type LessonImageLicence = (typeof LESSON_IMAGE_LICENCES)[number];

/** The legal basis of the use: the licence itself, art. 70-bis l. 633/1941, or none known yet. */
export const LESSON_IMAGE_BASES = ['licence', 'art70bis', 'none'] as const;
export type LessonImageBasis = (typeof LESSON_IMAGE_BASES)[number];

export const LESSON_IMAGE_ORIGINS = ['publisher_plate', 'commons', 'teacher_photo', 'web'] as const;
export type LessonImageOrigin = (typeof LESSON_IMAGE_ORIGINS)[number];

/** Who chose an image: one the teacher picked is never dropped by a merge (the rule of 21/09). */
export const LESSON_IMAGE_PICKERS = ['teacher', 'agent'] as const;
export type LessonImagePicker = (typeof LESSON_IMAGE_PICKERS)[number];

/** A closed pause has three options and a right one; an open one is answered on paper. */
export const LESSON_PAUSE_KINDS = ['closed', 'open'] as const;
export type LessonPauseKind = (typeof LESSON_PAUSE_KINDS)[number];

export const LESSON_GAME_KINDS = ['cards', 'timeline', 'points'] as const;
export type LessonGameKind = (typeof LESSON_GAME_KINDS)[number];

export const LESSON_GAME_TONES = ['neutral', 'orange', 'gold', 'green'] as const;
export type LessonGameTone = (typeof LESSON_GAME_TONES)[number];

/** A stop of the timeline above or below the line (in a history of art: art above, history below). */
export const LESSON_TIMELINE_ROWS = ['above', 'below'] as const;
export type LessonTimelineRow = (typeof LESSON_TIMELINE_ROWS)[number];

export const LESSON_CARD_FIELD_TYPES = ['short', 'long', 'date', 'choice'] as const;
export type LessonCardFieldType = (typeof LESSON_CARD_FIELD_TYPES)[number];

/** An image of a slide. `caption` says the subject and is the alternative text. */
export interface ImageRef {
  source: Open<LessonImageSource>;
  /** The attachment id, the file name on Commons (without «File:»), the address or the data URL. */
  ref: string;
  caption: string;
  pickedBy: Open<LessonImagePicker> | null;
  licence: Open<LessonImageLicence>;
  basis: Open<LessonImageBasis>;
  origin: Open<LessonImageOrigin> | null;
  author: string;
  /** The attribution line as the licence asks it («Sailko, CC BY 3.0»). */
  attribution: string;
  /** Where it comes from, for the credits page: an address, a book and its page. */
  citation: string;
}

/** The card of a slide: a template (by id) and its fields by key. */
export interface SlideCard {
  template: string;
  fields: Record<string, string>;
}

export interface SlideResource {
  title: string;
  url: string;
}

/** The question the told lesson stops on: on the board, answered aloud or on the numbered sheet. */
export interface SlidePause {
  kind: Open<LessonPauseKind>;
  question: string;
  /** Closed: the options, A B C. */
  options: string[];
  /** Closed: the index of the right option. */
  correct: number | null;
  /** The expected answer, or what to say after a closed one. */
  answer: string;
  /** A competence of the preset (in a history of art: reading a work, chronology…). */
  competence: string | null;
}

export interface GameCard {
  /** Index in `slide.images` of the picture on the front. */
  image: number | null;
  label: string;
  title: string;
  text: string;
  tone: Open<LessonGameTone>;
}

export interface CardsGame {
  kind: 'cards';
  question: string;
  /** Hands are counted for each card before it turns. */
  vote: boolean;
  cards: GameCard[];
}

export interface TimelineStop {
  year: string;
  title: string;
  text: string;
  image: number | null;
  row: Open<LessonTimelineRow> | null;
}

export interface TimelineGame {
  kind: 'timeline';
  question: string;
  stops: TimelineStop[];
}

export interface ImagePoint {
  /** Percent of the width and height of the main image. */
  x: number;
  y: number;
  title: string;
  text: string;
}

export interface PointsGame {
  kind: 'points';
  question: string;
  points: ImagePoint[];
}

/** A game on the slide. A kind this version does not know is dropped on reading, with a warning. */
export type SlideGame = CardsGame | TimelineGame | PointsGame;

export interface LikelyQuestion {
  q: string;
  a: string;
}

/** What only the teacher reads: never on the wall, never in the handout, never to students. */
export interface PrivateNotes {
  /** How to lead the slide: where to point, what to ask, plan B. */
  direction: string;
  /** The slide told aloud, as the teacher would say it. */
  spoken: string;
  /** «Se te lo chiedono»: likely questions with their answer. */
  questions: LikelyQuestion[];
  dates: string[];
  further: string[];
  links: string[];
}

export interface SlideNotes {
  /** The study text, written like a book: the teacher reads it while teaching; it becomes the handout. */
  study: string;
  private: PrivateNotes;
  /** The textbook pages of this slide, already clean: «pagine 99-104». */
  pages: string;
}

export interface Slide {
  /** Stable and short: merges, differences and the bookmark use it. */
  id: string;
  /** A section of the preset (opening, context, work…). */
  section: string;
  title: string;
  move: Open<LessonSlideMove> | null;
  minutes: number | null;
  hidden: boolean;
  /** The projected text. */
  text: string;
  keyPoints: string[];
  card: SlideCard | null;
  /** The first is the main image, the others the details, in order. */
  images: ImageRef[];
  /** Hides the caption and the attribution on the wall (a game where the name gives the answer away). */
  deferCaption: boolean;
  otherSubjects: string;
  /** «Il guizzo»: the link to today. */
  today: string;
  resources: SlideResource[];
  pause: SlidePause | null;
  game: SlideGame | null;
  notes: SlideNotes;
}

export interface LessonDeck {
  format: typeof LESSON_DECK_FORMAT;
  /** The id of the presentation in the teacher's drawer, when the file was exported from it. */
  deckId?: string;
  /** The version number it was exported from: loaded back, it becomes the next version. */
  basedOn?: number;
  title: string;
  summary: string;
  /** The «filo rosso»: the thesis of the hour in one sentence, centre of the map. */
  thread: string;
  kind: Open<LessonDeckKind>;
  subject: string | null;
  schoolLevel: string | null;
  year: number | null;
  pages: string | null;
  /** One sentence the teacher writes; never computed on its own. */
  homework: string;
  /** The preset whose rules check it (`generic`, `storia-arte`, …). */
  preset: string;
  slides: Slide[];
}

/** A field of a card template. */
export interface CardTemplateField {
  key: string;
  label: string;
  type: Open<LessonCardFieldType>;
  /** Shown on the wall (otherwise only in the Regia and the handout). */
  projected: boolean;
  required: boolean;
  /** For `choice`: the values. */
  options: string[];
}

/** A reading level: the fields read together (what, how, meaning). */
export interface CardReadingLevel {
  id: string;
  label: string;
  fields: string[];
}

/** How many images a slide with this card needs, by the value of a field (more for architecture). */
export interface CardPhotoRule {
  field: string | null;
  minimum: number;
  byValue: Record<string, number>;
}

/** A card template is data: «Opera» for art, «Scheda» for any subject (LEZ-3, LEZ-31). */
export interface CardTemplate {
  id: string;
  label: string;
  fields: CardTemplateField[];
  readingLevels: CardReadingLevel[];
  photos: CardPhotoRule;
  /** The field holding the date of the subject, for the timeline. */
  dateField: string | null;
}

export function emptyNotes(): SlideNotes {
  return {
    study: '',
    private: { direction: '', spoken: '', questions: [], dates: [], further: [], links: [] },
    pages: '',
  };
}

export function emptySlide(id: string): Slide {
  return {
    id,
    section: '',
    title: '',
    move: null,
    minutes: null,
    hidden: false,
    text: '',
    keyPoints: [],
    card: null,
    images: [],
    deferCaption: false,
    otherSubjects: '',
    today: '',
    resources: [],
    pause: null,
    game: null,
    notes: emptyNotes(),
  };
}

export function emptyDeck(preset = 'generic'): LessonDeck {
  return {
    format: LESSON_DECK_FORMAT,
    title: '',
    summary: '',
    thread: '',
    kind: 'lesson',
    subject: null,
    schoolLevel: null,
    year: null,
    pages: null,
    homework: '',
    preset,
    slides: [],
  };
}

/** Whether a value is one this version knows. */
export function isKnown<T extends string>(values: readonly T[], value: string | null): value is T {
  return value !== null && (values as readonly string[]).includes(value);
}

/** The id of a new slide, never used in the deck: `s1`, `s2`, … */
export function nextSlideId(deck: Pick<LessonDeck, 'slides'>): string {
  const used = new Set(deck.slides.map((s) => s.id));
  let n = deck.slides.length + 1;
  while (used.has(`s${n}`)) n += 1;
  return `s${n}`;
}

/** What a slide id may be: short, plain, safe in an address. */
export const SLIDE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;
