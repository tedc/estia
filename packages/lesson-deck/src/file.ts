import {
  type CardsGame,
  type GameCard,
  type ImagePoint,
  type ImageRef,
  LESSON_DECK_FORMAT,
  LESSON_GAME_KINDS,
  type LessonDeck,
  type LikelyQuestion,
  type PointsGame,
  SLIDE_ID_PATTERN,
  type Slide,
  type SlideCard,
  type SlideGame,
  type SlideNotes,
  type SlidePause,
  type SlideResource,
  type TimelineGame,
  type TimelineStop,
} from './model';

/**
 * The file of a presentation, version 1 (docs/formats/lezioni.md): JSON, written by the tool, by an
 * agent or by hand. Reading never throws: it says what is wrong, with the place, in Italian.
 *
 * Reading is lenient where it is safe: a missing text is empty, a missing list is empty, a missing
 * licence is `unknown` and a missing basis is `none` (so the image is never published by mistake).
 * Keys it does not know are dropped. The zod schema `LessonDeckSchema` of `packages/contracts` reads
 * the same way; a test keeps the two in step.
 */

export type FileResult =
  | { ok: true; deck: LessonDeck; warnings: string[] }
  | { ok: false; error: string };

export type MigrateResult =
  | { ok: true; data: Record<string, unknown>; warnings: string[] }
  | { ok: false; error: string };

/** Writes the file: indented JSON, one newline at the end. */
export function toFile(deck: LessonDeck): string {
  return `${JSON.stringify(deck, null, 2)}\n`;
}

/** Reads a file (its text, or the JSON already parsed): migrate, then every field checked. */
export function fromFile(input: unknown): FileResult {
  let data = input;
  if (typeof input === 'string') {
    try {
      data = JSON.parse(input);
    } catch {
      return { ok: false, error: 'Il file non è un JSON valido.' };
    }
  }
  const migrated = migrate(data);
  if (!migrated.ok) return migrated;
  const parsed = parseDeck(migrated.data);
  if (!parsed.ok) return parsed;
  return { ok: true, deck: parsed.deck, warnings: migrated.warnings };
}

/**
 * Brings a file this version can read to the shape of version 1, the only one today: a slide without an
 * id receives a stable one (the same file always gets the same ids), a game of a kind this version does
 * not know is dropped with a warning. A newer or unknown `format` is refused.
 */
export function migrate(data: unknown): MigrateResult {
  if (!isRecord(data))
    return { ok: false, error: 'Non è un file di «Lezioni»: manca il contenuto.' };
  const format = data.format;
  if (format === undefined) {
    return {
      ok: false,
      error: 'Non è un file di «Lezioni»: manca il numero del formato (format).',
    };
  }
  if (typeof format !== 'number' || !Number.isInteger(format) || format < 1) {
    return {
      ok: false,
      error: `Il formato ${JSON.stringify(format)} non è un formato di «Lezioni».`,
    };
  }
  if (format > LESSON_DECK_FORMAT) {
    return {
      ok: false,
      error: `Questo file è del formato ${format}, più nuovo di quello che questa versione di «Lezioni» sa leggere (${LESSON_DECK_FORMAT}): aggiorna lo strumento.`,
    };
  }
  const warnings: string[] = [];
  const out: Record<string, unknown> = { ...data };
  if (Array.isArray(data.slides)) {
    const slides = data.slides.map((s) => (isRecord(s) ? { ...s } : s));
    const used = new Set(
      slides.flatMap((s) => (isRecord(s) && typeof s.id === 'string' && s.id ? [s.id] : [])),
    );
    let given = 0;
    slides.forEach((s, i) => {
      if (!isRecord(s)) return;
      if (s.id === undefined || s.id === '') {
        s.id = stableId(typeof s.title === 'string' ? s.title : `${i}`, used);
        used.add(s.id as string);
        given += 1;
      }
      if (isRecord(s.game) && !(LESSON_GAME_KINDS as readonly unknown[]).includes(s.game.kind)) {
        warnings.push(
          `Slide ${i + 1}: il gioco «${String(s.game.kind ?? 'senza tipo')}» non si conosce in questa versione ed è stato tolto.`,
        );
        s.game = null;
      }
    });
    if (given > 0) warnings.push(`${given} slide senza id: hanno ricevuto un id stabile.`);
    out.slides = slides;
  }
  return { ok: true, data: out, warnings };
}

/** An id from the title (FNV-1a, base 36): the same title gives the same id, a clash a suffix. */
function stableId(seed: string, used: Set<string>): string {
  let hash = 0x811c9dc5;
  for (const ch of seed.trim().toLowerCase()) {
    hash ^= ch.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  const base = `s${hash.toString(36).padStart(7, '0').slice(0, 7)}`;
  let id = base;
  for (let n = 2; used.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

/** A wrong field: thrown inside the reader, caught at its top, never outside. */
class FieldError {
  constructor(readonly message: string) {}
}

function fail(path: string, what: string): never {
  throw new FieldError(`${path}: ${what}.`);
}

/** Reads a deck already migrated to version 1. */
export function parseDeck(data: unknown): FileResult {
  try {
    return { ok: true, deck: readDeck(data), warnings: [] };
  } catch (e) {
    if (e instanceof FieldError) return { ok: false, error: e.message };
    throw e;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function record(v: unknown, path: string): Record<string, unknown> {
  if (!isRecord(v)) fail(path, 'deve essere un oggetto');
  return v;
}

function text(v: unknown, path: string, fallback = ''): string {
  if (v === undefined) return fallback;
  if (typeof v !== 'string') fail(path, 'deve essere un testo');
  return v;
}

function word(v: unknown, path: string, fallback?: string): string {
  if (v === undefined && fallback !== undefined) return fallback;
  if (v === undefined) fail(path, 'manca');
  if (typeof v !== 'string' || v === '') fail(path, 'deve essere un testo non vuoto');
  return v;
}

function nullableText(v: unknown, path: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') fail(path, 'deve essere un testo o null');
  return v;
}

function nullableWord(v: unknown, path: string): string | null {
  if (v === undefined || v === null) return null;
  return word(v, path);
}

function flag(v: unknown, path: string): boolean {
  if (v === undefined) return false;
  if (typeof v !== 'boolean') fail(path, 'deve essere true o false');
  return v;
}

function number(v: unknown, path: string, opts: { int?: boolean; min?: number; max?: number }) {
  if (typeof v !== 'number' || !Number.isFinite(v)) fail(path, 'deve essere un numero');
  if (opts.int && !Number.isInteger(v)) fail(path, 'deve essere un numero intero');
  if (opts.min !== undefined && v < opts.min) fail(path, `deve essere almeno ${opts.min}`);
  if (opts.max !== undefined && v > opts.max) fail(path, `deve essere al massimo ${opts.max}`);
  return v;
}

function nullableNumber(
  v: unknown,
  path: string,
  opts: { int?: boolean; min?: number; max?: number },
): number | null {
  if (v === undefined || v === null) return null;
  return number(v, path, opts);
}

function list<T>(v: unknown, path: string, item: (x: unknown, path: string) => T): T[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) fail(path, 'deve essere un elenco');
  return v.map((x, i) => item(x, `${path}[${i}]`));
}

const textItem = (v: unknown, path: string) => {
  if (typeof v !== 'string') fail(path, 'deve essere un testo');
  return v;
};

function readDeck(v: unknown): LessonDeck {
  const d = record(v, 'presentazione');
  if (d.format !== LESSON_DECK_FORMAT) fail('format', `deve essere ${LESSON_DECK_FORMAT}`);
  const deck: LessonDeck = {
    format: LESSON_DECK_FORMAT,
    title: text(d.title, 'title'),
    summary: text(d.summary, 'summary'),
    thread: text(d.thread, 'thread'),
    kind: word(d.kind, 'kind', 'lesson'),
    subject: nullableText(d.subject, 'subject'),
    schoolLevel: nullableText(d.schoolLevel, 'schoolLevel'),
    year: nullableNumber(d.year, 'year', { int: true, min: 1 }),
    pages: nullableText(d.pages, 'pages'),
    homework: text(d.homework, 'homework'),
    preset: word(d.preset, 'preset', 'generic'),
    slides: list(d.slides, 'slides', readSlide),
  };
  if (d.deckId !== undefined) deck.deckId = word(d.deckId, 'deckId');
  if (d.basedOn !== undefined) deck.basedOn = number(d.basedOn, 'basedOn', { int: true, min: 1 });
  const seen = new Set<string>();
  deck.slides.forEach((s, i) => {
    if (seen.has(s.id)) fail(`slides[${i}].id`, `«${s.id}» è già l'id di un'altra slide`);
    seen.add(s.id);
  });
  return deck;
}

function readSlide(v: unknown, path: string): Slide {
  const s = record(v, path);
  const id = word(s.id, `${path}.id`);
  if (!SLIDE_ID_PATTERN.test(id)) {
    fail(`${path}.id`, 'deve avere da 1 a 40 lettere, cifre, «-» o «_»');
  }
  return {
    id,
    section: text(s.section, `${path}.section`),
    title: text(s.title, `${path}.title`),
    move: nullableWord(s.move, `${path}.move`),
    minutes: nullableNumber(s.minutes, `${path}.minutes`, { min: 0 }),
    hidden: flag(s.hidden, `${path}.hidden`),
    text: text(s.text, `${path}.text`),
    keyPoints: list(s.keyPoints, `${path}.keyPoints`, textItem),
    card: s.card === undefined || s.card === null ? null : readCard(s.card, `${path}.card`),
    images: list(s.images, `${path}.images`, readImage),
    deferCaption: flag(s.deferCaption, `${path}.deferCaption`),
    otherSubjects: text(s.otherSubjects, `${path}.otherSubjects`),
    today: text(s.today, `${path}.today`),
    resources: list(s.resources, `${path}.resources`, readResource),
    pause: s.pause === undefined || s.pause === null ? null : readPause(s.pause, `${path}.pause`),
    game: s.game === undefined || s.game === null ? null : readGame(s.game, `${path}.game`),
    notes: readNotes(s.notes, `${path}.notes`),
  };
}

function readCard(v: unknown, path: string): SlideCard {
  const c = record(v, path);
  const fields: Record<string, string> = {};
  if (c.fields !== undefined) {
    for (const [key, value] of Object.entries(record(c.fields, `${path}.fields`))) {
      fields[key] = textItem(value, `${path}.fields.${key}`);
    }
  }
  return { template: word(c.template, `${path}.template`), fields };
}

function readImage(v: unknown, path: string): ImageRef {
  const m = record(v, path);
  return {
    source: word(m.source, `${path}.source`),
    ref: word(m.ref, `${path}.ref`),
    caption: text(m.caption, `${path}.caption`),
    pickedBy: nullableWord(m.pickedBy, `${path}.pickedBy`),
    licence: word(m.licence, `${path}.licence`, 'unknown'),
    basis: word(m.basis, `${path}.basis`, 'none'),
    origin: nullableWord(m.origin, `${path}.origin`),
    author: text(m.author, `${path}.author`),
    attribution: text(m.attribution, `${path}.attribution`),
    citation: text(m.citation, `${path}.citation`),
  };
}

function readResource(v: unknown, path: string): SlideResource {
  const r = record(v, path);
  return { title: text(r.title, `${path}.title`), url: word(r.url, `${path}.url`) };
}

function readPause(v: unknown, path: string): SlidePause {
  const p = record(v, path);
  return {
    kind: word(p.kind, `${path}.kind`),
    question: text(p.question, `${path}.question`),
    options: list(p.options, `${path}.options`, textItem),
    correct: nullableNumber(p.correct, `${path}.correct`, { int: true, min: 0 }),
    answer: text(p.answer, `${path}.answer`),
    competence: nullableWord(p.competence, `${path}.competence`),
  };
}

const imageIndex = (v: unknown, path: string) => nullableNumber(v, path, { int: true, min: 0 });

function readGame(v: unknown, path: string): SlideGame {
  const g = record(v, path);
  const question = text(g.question, `${path}.question`);
  switch (g.kind) {
    case 'cards':
      return {
        kind: 'cards',
        question,
        vote: flag(g.vote, `${path}.vote`),
        cards: list(g.cards, `${path}.cards`, (x, p): GameCard => {
          const c = record(x, p);
          return {
            image: imageIndex(c.image, `${p}.image`),
            label: text(c.label, `${p}.label`),
            title: text(c.title, `${p}.title`),
            text: text(c.text, `${p}.text`),
            tone: word(c.tone, `${p}.tone`, 'neutral'),
          };
        }),
      } satisfies CardsGame;
    case 'timeline':
      return {
        kind: 'timeline',
        question,
        stops: list(g.stops, `${path}.stops`, (x, p): TimelineStop => {
          const t = record(x, p);
          return {
            year: text(t.year, `${p}.year`),
            title: text(t.title, `${p}.title`),
            text: text(t.text, `${p}.text`),
            image: imageIndex(t.image, `${p}.image`),
            row: nullableWord(t.row, `${p}.row`),
          };
        }),
      } satisfies TimelineGame;
    case 'points':
      return {
        kind: 'points',
        question,
        points: list(g.points, `${path}.points`, (x, p): ImagePoint => {
          const t = record(x, p);
          return {
            x: number(t.x, `${p}.x`, { min: 0, max: 100 }),
            y: number(t.y, `${p}.y`, { min: 0, max: 100 }),
            title: text(t.title, `${p}.title`),
            text: text(t.text, `${p}.text`),
          };
        }),
      } satisfies PointsGame;
    default:
      return fail(`${path}.kind`, 'deve essere cards, timeline o points');
  }
}

function readNotes(v: unknown, path: string): SlideNotes {
  const n = v === undefined ? {} : record(v, path);
  const p = n.private === undefined ? {} : record(n.private, `${path}.private`);
  const pp = `${path}.private`;
  return {
    study: text(n.study, `${path}.study`),
    private: {
      direction: text(p.direction, `${pp}.direction`),
      spoken: text(p.spoken, `${pp}.spoken`),
      questions: list(p.questions, `${pp}.questions`, (x, qp): LikelyQuestion => {
        const q = record(x, qp);
        return { q: text(q.q, `${qp}.q`), a: text(q.a, `${qp}.a`) };
      }),
      dates: list(p.dates, `${pp}.dates`, textItem),
      further: list(p.further, `${pp}.further`, textItem),
      links: list(p.links, `${pp}.links`, textItem),
    },
    pages: text(n.pages, `${path}.pages`),
  };
}
