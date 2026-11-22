import { describe, expect, it } from 'vitest';
import { fakeDeck } from './fake-decks';
import {
  canPublish,
  checkDeck,
  checkFile,
  type DeckCheck,
  emptySlide,
  type ImageRef,
  LESSON_CHECK_CODES,
  LESSON_PUBLISH_CHECKS,
  type LessonCheckCode,
  type LessonDeck,
  type LessonRules,
  PRESETS,
  presetRules,
  resolveRules,
  type Slide,
  sampleDeck,
  toFile,
} from './index';

/** Invented words, never a real text: `n` of them. */
function words(n: number, seed = 'parola'): string {
  return Array.from({ length: n }, (_, i) => `${seed}${i % 7}`).join(' ');
}

const image = (over: Partial<ImageRef> = {}): ImageRef => ({
  source: 'attachment',
  ref: 'att_inventato',
  caption: 'Un disegno inventato del docente',
  pickedBy: 'teacher',
  licence: 'own',
  basis: 'licence',
  origin: 'teacher_photo',
  author: 'Il docente',
  attribution: '',
  citation: '',
  ...over,
});

function slide(id: string, over: Partial<Slide> = {}): Slide {
  return {
    ...emptySlide(id),
    title: `Titolo ${id}`,
    section: 'contenuto',
    move: 'explain',
    minutes: 5,
    text: 'Un testo breve proiettato sul muro.',
    keyPoints: ['Primo punto', 'Secondo punto'],
    images: [image()],
    notes: {
      study: words(90, `studio${id}`),
      private: { direction: '', spoken: '', questions: [], dates: [], further: [], links: [] },
      pages: 'pagina 10',
    },
    ...over,
  };
}

const operaCard = (over: Record<string, string> = {}) => ({
  template: 'opera',
  fields: {
    title: 'Opera inventata',
    author: 'Autore inventato',
    date: '1504',
    description: 'Che cosa si vede.',
    analysis: 'Come è fatta.',
    meaning: 'Che cosa vuol dire.',
    reception: 'Come fu accolta.',
    genre: 'pittura',
    ...over,
  },
});

/** A generic lesson with no finding at all: 6 slides, 40 minutes. */
function goodGeneric(): LessonDeck {
  return {
    format: 1,
    title: 'Una lezione inventata',
    summary: 'Un sommario.',
    thread: 'Un filo rosso.',
    kind: 'lesson',
    subject: null,
    schoolLevel: null,
    year: null,
    pages: null,
    homework: '',
    preset: 'generic',
    slides: [
      slide('s1', { section: 'apertura', move: 'ask' }),
      slide('s2', { minutes: 8 }),
      slide('s3', { move: 'activity', section: 'attivita', minutes: 8 }),
      slide('s4', { minutes: 8 }),
      slide('s5', { move: 'check', section: 'verifica' }),
      slide('s6', { move: 'ask', section: 'sintesi', minutes: 6 }),
    ],
  };
}

/** An art lesson with no finding at all in `storia-arte`: 8 slides, 40 minutes, the canonical order. */
function goodArt(): LessonDeck {
  const study = (id: string) => `Opera inventata, 1504. ${words(100, `${id}studio`)}`;
  return {
    ...goodGeneric(),
    preset: 'storia-arte',
    slides: [
      slide('a1', { section: 'apertura', move: 'ask', notes: notes(study('a1')) }),
      slide('a2', { section: 'contesto', notes: notes(study('a2')) }),
      slide('a3', { section: 'artista', move: 'observe', notes: notes(study('a3')) }),
      slide('a4', { section: 'opera', card: operaCard(), notes: notes(study('a4')) }),
      slide('a5', {
        section: 'opera',
        move: 'observe',
        card: operaCard({ date: '1510' }),
        notes: notes(study('a5')),
      }),
      slide('a6', { section: 'confronto', move: 'compare', notes: notes(study('a6')) }),
      slide('a7', { section: 'significato', notes: notes(study('a7')) }),
      slide('a8', { section: 'oggi', move: 'check', notes: notes(study('a8')) }),
    ],
  };
}

function notes(study: string, pages = 'pagina 10'): Slide['notes'] {
  return {
    study,
    private: { direction: '', spoken: '', questions: [], dates: [], further: [], links: [] },
    pages,
  };
}

const codes = (found: DeckCheck[]) => found.map((c) => c.code);

function at(deck: LessonDeck, i: number): Slide {
  const s = deck.slides[i];
  if (!s) throw new Error(`no slide ${i}`);
  return s;
}

describe('the invented good decks', () => {
  it('have no finding with their preset', () => {
    expect(checkDeck(goodGeneric(), presetRules('generic'))).toEqual([]);
    expect(checkDeck(goodArt(), presetRules('storia-arte'))).toEqual([]);
  });
});

type Case = [LessonCheckCode, 'generic' | 'storia-arte', (deck: LessonDeck) => void];

/** One invented mistake for each check of the presets: present with it, absent without. */
const CASES: Case[] = [
  ['preset_unknown', 'generic', (d) => (d.preset = 'astrologia')],
  ['deck_title_missing', 'generic', (d) => (d.title = '  ')],
  ['deck_slide_count', 'generic', (d) => d.slides.splice(2)],
  ['deck_minutes', 'generic', (d) => (at(d, 1).minutes = 40)],
  ['image_basis_missing', 'generic', (d) => (at(d, 0).images = [image({ basis: 'none' })])],
  ['image_basis_missing', 'generic', (d) => (at(d, 0).images = [image({ basis: 'treaty' })])],
  ['image_licence_unknown', 'generic', (d) => (at(d, 1).images = [image({ licence: 'unknown' })])],
  ['image_licence_unknown', 'generic', (d) => (at(d, 1).images = [image({ licence: 'cc_nc_9' })])],
  ['image_caption_missing', 'generic', (d) => (at(d, 1).images = [image({ caption: '' })])],
  ['section_unknown', 'generic', (d) => (at(d, 1).section = 'astronave')],
  ['section_unknown', 'generic', (d) => (at(d, 1).section = '')],
  ['section_count', 'generic', (d) => (at(d, 1).section = 'apertura')],
  ['section_order', 'generic', (d) => (at(d, 4).section = 'apertura')],
  ['section_card_missing', 'storia-arte', (d) => (at(d, 3).card = null)],
  ['move_missing', 'generic', (d) => (at(d, 1).move = null)],
  ['move_unknown', 'generic', (d) => (at(d, 1).move = 'danza')],
  ['minutes_missing', 'generic', (d) => (at(d, 1).minutes = null)],
  [
    'passive_streak',
    'generic',
    (d) => {
      at(d, 2).move = 'video';
      at(d, 4).move = 'change_of_pace';
    },
  ],
  ['text_too_long', 'storia-arte', (d) => (at(d, 1).text = 'x'.repeat(651))],
  ['key_points_count', 'storia-arte', (d) => (at(d, 1).keyPoints = ['Uno solo'])],
  ['key_point_too_long', 'storia-arte', (d) => (at(d, 1).keyPoints = ['y'.repeat(121), 'Due'])],
  ['study_short', 'generic', (d) => (at(d, 1).notes.study = '')],
  ['study_short', 'storia-arte', (d) => (at(d, 1).notes.study = words(40))],
  ['study_too_long', 'storia-arte', (d) => (at(d, 1).notes.study = words(700))],
  [
    'card_template_unknown',
    'generic',
    (d) => (at(d, 1).card = { template: 'ricetta', fields: {} }),
  ],
  ['card_field_missing', 'storia-arte', (d) => (at(d, 3).card = operaCard({ author: '' }))],
  ['card_photos_few', 'storia-arte', (d) => (at(d, 3).card = operaCard({ genre: 'scultura' }))],
  [
    'pause_question_missing',
    'generic',
    (d) =>
      (at(d, 1).pause = {
        kind: 'open',
        question: '',
        options: [],
        correct: null,
        answer: '',
        competence: null,
      }),
  ],
  [
    'pause_closed_incomplete',
    'generic',
    (d) =>
      (at(d, 1).pause = {
        kind: 'closed',
        question: 'Quale?',
        options: ['A', 'B'],
        correct: 0,
        answer: '',
        competence: null,
      }),
  ],
  [
    'pause_open_with_options',
    'generic',
    (d) =>
      (at(d, 1).pause = {
        kind: 'open',
        question: 'Perché?',
        options: ['A'],
        correct: null,
        answer: '',
        competence: null,
      }),
  ],
  [
    'pause_competence_unknown',
    'storia-arte',
    (d) =>
      (at(d, 1).pause = {
        kind: 'open',
        question: 'Perché?',
        options: [],
        correct: null,
        answer: '',
        competence: 'GIARDINAGGIO',
      }),
  ],
  [
    'game_image_missing',
    'generic',
    (d) =>
      (at(d, 1).game = {
        kind: 'cards',
        question: 'Quale?',
        vote: false,
        cards: [
          { image: 0, label: 'A', title: 'A', text: '', tone: 'neutral' },
          { image: 3, label: 'B', title: 'B', text: '', tone: 'neutral' },
        ],
      }),
  ],
  [
    'game_image_missing',
    'generic',
    (d) => {
      at(d, 1).images = [];
      at(d, 1).game = { kind: 'points', question: 'Dove?', points: [] };
    },
  ],
];

describe('checkDeck: every check, with and without its mistake', () => {
  it('covers every code that a preset can find', () => {
    const covered = new Set(CASES.map(([code]) => code));
    const fileOrTeacher = (c: string) => c.startsWith('file_') || c.startsWith('teacher_');
    expect(LESSON_CHECK_CODES.filter((c) => !fileOrTeacher(c) && !covered.has(c))).toEqual([]);
  });

  it.each(CASES)('%s (%s)', (code, preset, mistake) => {
    const good = preset === 'generic' ? goodGeneric() : goodArt();
    const rules = presetRules(preset);
    expect(codes(checkDeck(good, rules))).not.toContain(code);
    mistake(good);
    const found = checkDeck(good, rules).filter((c) => c.code === code);
    expect(found.length).toBeGreaterThan(0);
    for (const c of found) {
      expect(c.message.length).toBeGreaterThan(10);
      expect(c.severity).toBe(
        (LESSON_PUBLISH_CHECKS as readonly string[]).includes(code)
          ? 'needed_to_publish'
          : 'advice',
      );
    }
  });

  it('names the slide and the field', () => {
    const d = goodGeneric();
    at(d, 2).images = [image(), image({ basis: 'none' })];
    expect(checkDeck(d, presetRules('generic'))).toEqual([
      {
        code: 'image_basis_missing',
        severity: 'needed_to_publish',
        slideId: 's3',
        field: 'images[1].basis',
        message: expect.stringContaining('Slide 3'),
      },
    ]);
  });

  it('leaves hidden slides out, as the projection does', () => {
    const d = goodGeneric();
    d.slides.push(slide('h', { hidden: true, minutes: 30, images: [image({ basis: 'none' })] }));
    expect(checkDeck(d, presetRules('generic'))).toEqual([]);
  });

  it('skips order and section counts in a rapid lesson, with its own measures', () => {
    const d = goodArt();
    d.kind = 'rapid';
    d.slides = d.slides.slice(0, 6).reverse();
    for (const s of d.slides) s.minutes = 4;
    expect(codes(checkDeck(d, presetRules('storia-arte')))).toEqual([]);
    d.slides = d.slides.slice(0, 2);
    expect(codes(checkDeck(d, presetRules('storia-arte')))).toEqual([
      'deck_slide_count',
      'deck_minutes',
    ]);
  });

  it('reads an unknown kind with the measures of a whole lesson', () => {
    const d = goodGeneric();
    d.kind = 'field_trip';
    expect(checkDeck(d, presetRules('generic'))).toEqual([]);
  });

  it('never throws on the invented decks with every field full, and gives stable codes only', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      for (const preset of PRESETS) {
        const found = checkDeck(fakeDeck(seed), presetRules(preset.id));
        for (const c of found) expect(LESSON_CHECK_CODES).toContain(c.code);
      }
    }
  });

  it('the example of docs/formats/lezioni.md can be published', () => {
    expect(canPublish(checkDeck(sampleDeck(), presetRules('generic')))).toBe(true);
  });
});

describe('checkFile and canPublish', () => {
  it('a broken file is the one finding, needed to publish', () => {
    const found = checkFile('{ "format": 1, "slides": [ ', presetRules('generic'));
    expect(found.deck).toBeNull();
    expect(found.checks).toEqual([
      {
        code: 'file_invalid',
        severity: 'needed_to_publish',
        slideId: null,
        field: null,
        message: 'Il file non è un JSON valido.',
      },
    ]);
    expect(canPublish(found.checks)).toBe(false);
  });

  it('a field of the wrong type says where', () => {
    const data = JSON.parse(toFile(goodGeneric()));
    data.slides[1].title = 42;
    const found = checkFile(data, presetRules('generic'));
    expect(found.checks[0]).toMatchObject({ code: 'file_invalid', field: 'slides[1].title' });
  });

  it('the warnings of the migration are advice', () => {
    const data = JSON.parse(toFile(goodGeneric()));
    delete data.slides[0].id;
    const found = checkFile(data, presetRules('generic'));
    expect(found.deck).not.toBeNull();
    expect(found.checks).toEqual([
      expect.objectContaining({ code: 'file_migrated', severity: 'advice' }),
    ]);
    expect(canPublish(found.checks)).toBe(true);
  });

  it('only the legal basis of the images and a broken file stop publishing', () => {
    expect([...LESSON_PUBLISH_CHECKS].sort()).toEqual(
      ['file_invalid', 'image_basis_missing', 'image_licence_unknown'].sort(),
    );
    const d = goodGeneric();
    at(d, 1).minutes = 50;
    at(d, 1).move = null;
    at(d, 1).text = 'z'.repeat(2000);
    expect(canPublish(checkDeck(d, presetRules('generic')))).toBe(true);
    at(d, 1).images = [image({ licence: 'unknown' })];
    expect(canPublish(checkDeck(d, presetRules('generic')))).toBe(false);
  });
});

describe('the presets', () => {
  it('generic and storia-arte, with the card templates «Scheda» and «Opera»', () => {
    expect(PRESETS.map((p) => p.id)).toEqual(['generic', 'storia-arte']);
    const art = presetRules('storia-arte');
    expect(art.cardTemplates.map((t) => [t.id, t.label])).toEqual([
      ['scheda', 'Scheda'],
      ['opera', 'Opera'],
    ]);
    expect(presetRules('generic').cardTemplates.map((t) => t.id)).toEqual(['scheda']);
    const opera = art.cardTemplates.find((t) => t.id === 'opera');
    expect(opera?.photos).toMatchObject({ field: 'genre', minimum: 1 });
    expect(opera?.dateField).toBe('date');
    expect(opera?.readingLevels.map((l) => l.id)).toEqual(['what', 'how', 'why']);
  });

  it('storia-arte has no places, no adopted textbook and no subjects of a school type', () => {
    for (const preset of PRESETS) {
      const json = JSON.stringify(preset.rules).toLowerCase();
      for (const word of ['firenze', 'toscana', 'artelogia', 'alberghier', 'agrari', 'cucina']) {
        expect(json).not.toContain(word);
      }
      expect(preset.rules.personal).toEqual({
        places: [],
        localFirst: false,
        studyChars: { withCard: null, withoutCard: null },
        incursions: null,
        pagesRequired: false,
      });
      expect(preset.rules.otherSubjects).toEqual([]);
    }
  });

  it('an unknown preset reads as generic', () => {
    expect(presetRules('astrologia')).toEqual(presetRules('generic'));
  });

  it('the moves of every preset are the moves of the model, with a hint and a register', () => {
    for (const preset of PRESETS) {
      for (const m of preset.rules.moves) {
        expect(m.hint.length).toBeGreaterThan(10);
        expect(['passive', 'active']).toContain(m.register);
      }
    }
  });

  it('presets are plain data: JSON gives them back the same', () => {
    for (const preset of PRESETS) {
      expect(JSON.parse(JSON.stringify(preset.rules))).toEqual(preset.rules);
    }
  });
});

describe('resolveRules: preset, school, teacher', () => {
  const art = () => presetRules('storia-arte');

  it('with no school and no teacher the preset stays as it is', () => {
    expect(resolveRules('storia-arte', null, null)).toEqual(art());
    expect(resolveRules(art(), {}, {})).toEqual(art());
  });

  it('the teacher turns an advice off', () => {
    const d = goodArt();
    at(d, 1).text = 'x'.repeat(700);
    const rules = resolveRules('storia-arte', null, { checks: { text_too_long: 'off' } });
    expect(codes(checkDeck(d, rules))).not.toContain('text_too_long');
  });

  it('the teacher cannot turn back on what the school turned off', () => {
    const d = goodArt();
    at(d, 1).text = 'x'.repeat(700);
    const rules = resolveRules(
      'storia-arte',
      { checks: { text_too_long: 'off' } },
      { checks: { text_too_long: 'advice' } },
    );
    expect(codes(checkDeck(d, rules))).not.toContain('text_too_long');
  });

  it('nobody turns off what is needed to publish', () => {
    const d = goodArt();
    at(d, 1).images = [image({ basis: 'none' })];
    const rules = resolveRules(
      'storia-arte',
      { checks: { image_basis_missing: 'off' } as LessonRules['checks'] },
      { checks: { image_basis_missing: 'off', file_invalid: 'off' } as LessonRules['checks'] },
    );
    expect(checkDeck(d, rules)).toEqual([
      expect.objectContaining({ code: 'image_basis_missing', severity: 'needed_to_publish' }),
    ]);
    expect(checkFile('nope', rules).checks[0]?.code).toBe('file_invalid');
  });

  it('the teacher loosens a limit, never makes it stricter than the school', () => {
    const school = { limits: { textMaxChars: 500 } };
    expect(
      resolveRules('storia-arte', school, { limits: { textMaxChars: 800 } }).limits.textMaxChars,
    ).toBe(800);
    expect(
      resolveRules('storia-arte', school, { limits: { textMaxChars: 200 } }).limits.textMaxChars,
    ).toBe(500);
    expect(
      resolveRules('storia-arte', school, { limits: { textMaxChars: null } }).limits.textMaxChars,
    ).toBeNull();
    // a minimum: lower is looser
    expect(
      resolveRules('storia-arte', null, { limits: { studyMinChars: 100 } }).limits.studyMinChars,
    ).toBe(100);
    expect(
      resolveRules('storia-arte', null, { limits: { studyMinChars: 900 } }).limits.studyMinChars,
    ).toBe(500);
    // no limit at the school stays no limit
    expect(
      resolveRules(
        'storia-arte',
        { limits: { textMaxChars: null } },
        { limits: { textMaxChars: 300 } },
      ).limits.textMaxChars,
    ).toBeNull();
  });

  it('the teacher loosens the measures of a kind, never tightens them', () => {
    const rules = resolveRules('storia-arte', null, {
      measures: { lesson: { slidesMax: 25, slidesMin: 12, minutesMin: 20, minutesMax: 40 } },
    });
    expect(rules.measures.lesson).toMatchObject({
      slidesMax: 25,
      slidesMin: 8,
      minutesMin: 20,
      minutesMax: 55,
    });
  });

  it('the school may make a limit stricter than the preset', () => {
    const d = goodArt();
    at(d, 1).text = 'x'.repeat(400);
    expect(
      codes(checkDeck(d, resolveRules('storia-arte', { limits: { textMaxChars: 300 } }, null))),
    ).toContain('text_too_long');
  });

  it('the school may write its own sections and moves; the teacher may not', () => {
    const school = {
      sections: [{ id: 'unica', label: 'Unica', phase: 1, min: null, max: null, card: null }],
    };
    const rules = resolveRules('generic', school, { sections: [] } as never);
    expect(rules.sections.map((s) => s.id)).toEqual(['unica']);
  });
});

describe('the personal rules of the teacher, only advice', () => {
  const personal = (over: Partial<LessonRules['personal']>) =>
    resolveRules('storia-arte', null, {
      personal: {
        places: [],
        localFirst: false,
        studyChars: { withCard: null, withoutCard: null },
        incursions: null,
        pagesRequired: false,
        ...over,
      },
    });

  it('the school layer cannot set them', () => {
    const rules = resolveRules('storia-arte', { personal: { pagesRequired: true } } as never, null);
    expect(rules.personal.pagesRequired).toBe(false);
  });

  it('teacher_pages_missing', () => {
    const d = goodArt();
    const rules = personal({ pagesRequired: true });
    expect(codes(checkDeck(d, rules))).toEqual([]);
    at(d, 2).notes.pages = '';
    expect(checkDeck(d, rules)).toEqual([
      expect.objectContaining({
        code: 'teacher_pages_missing',
        slideId: 'a3',
        field: 'notes.pages',
        severity: 'advice',
      }),
    ]);
  });

  it('teacher_study_short', () => {
    const d = goodArt();
    const rules = personal({ studyChars: { withCard: 1200, withoutCard: 400 } });
    expect(codes(checkDeck(d, rules))).toEqual(['teacher_study_short', 'teacher_study_short']);
    for (const s of d.slides)
      if (s.card) s.notes.study = `Opera inventata, 1504. ${words(140, `${s.id}studio`)}`;
    expect(codes(checkDeck(d, rules))).toEqual([]);
  });

  it('teacher_incursion_missing', () => {
    const d = goodArt();
    const rules = personal({ incursions: 1 });
    expect(codes(checkDeck(d, rules))).toEqual(['teacher_incursion_missing']);
    at(d, 7).today = 'Un artista di oggi rifà la stessa posa.';
    expect(codes(checkDeck(d, rules))).toEqual([]);
  });

  it('teacher_local_work_missing and teacher_local_work_minutes', () => {
    const d = goodArt();
    const rules = personal({ places: ['Borgo Inventato'], localFirst: true });
    expect(codes(checkDeck(d, rules))).toEqual(['teacher_local_work_missing']);
    at(d, 4).card = operaCard({ date: '1510', location: 'Museo di Borgo Inventato' });
    at(d, 4).minutes = 3;
    at(d, 3).minutes = 7;
    expect(codes(checkDeck(d, rules))).toEqual(['teacher_local_work_minutes']);
    at(d, 4).minutes = 7;
    expect(codes(checkDeck(d, rules))).toEqual([]);
  });

  it('the teacher can turn a personal advice off too', () => {
    const d = goodArt();
    at(d, 2).notes.pages = '';
    const rules = resolveRules('storia-arte', null, {
      checks: { teacher_pages_missing: 'off' },
      personal: { ...presetRules('storia-arte').personal, pagesRequired: true },
    });
    expect(checkDeck(d, rules)).toEqual([]);
  });
});
