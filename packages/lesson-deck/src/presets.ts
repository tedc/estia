import type { CardTemplate, LessonSlideMove } from './model';

/**
 * The rules that check a presentation (LEZ-3), as data: no choice of a school or of a teacher is fixed in
 * the code (AGENTS.md §7). Three layers, joined by `resolveRules`:
 *
 * 1. the **preset** of the repository (`generic`, `storia-arte`);
 * 2. the **school** (a group of `apps/api/src/school-settings/criteria.ts`, LEZ-39): it may change any
 *    number, the sections and the moves, and turn an advice off; empty until LEZ-39;
 * 3. the **teacher** (their profile): only looser — an advice off, a limit wider — and their own personal
 *    rules, which are only advice and nobody else sees (decision LEZ-24 of 22/11).
 *
 * Nothing here ever blocks saving or teaching: the checks are advice, and only the legal basis of an
 * image and a broken file stop publishing to students (`LESSON_PUBLISH_CHECKS` in `check.ts`), and no
 * layer can change that.
 */

/** What a layer may do to an advice: leave it on, or turn it off. */
export const LESSON_CHECK_LEVELS = ['off', 'advice'] as const;
export type LessonCheckLevel = (typeof LESSON_CHECK_LEVELS)[number];

/** A section of the lesson and its place: sections go by non-decreasing `phase`. */
export interface SectionRule {
  id: string;
  label: string;
  phase: number;
  /** Slides of this section in a lesson: at least, at most (null: no limit). */
  min: number | null;
  max: number | null;
  /** The card template a slide of this section should carry (an «opera» slide has the «Opera» card). */
  card: string | null;
}

export const LESSON_MOVE_REGISTERS = ['passive', 'active'] as const;
export type LessonMoveRegister = (typeof LESSON_MOVE_REGISTERS)[number];

/** A move: its name, the hint read live in the Regia, and whether the class listens or works. */
export interface MoveRule {
  id: LessonSlideMove | (string & Record<never, never>);
  label: string;
  hint: string;
  register: LessonMoveRegister;
}

/** The size of a kind of lesson. */
export interface Measure {
  slidesMin: number | null;
  slidesMax: number | null;
  minutesMin: number | null;
  minutesMax: number | null;
  /** Sections in the order of their phase (a rapid lesson goes by ideas, not by order). */
  sectionOrder: boolean;
  /** The minimum and maximum slides of each section. */
  sectionCounts: boolean;
}

/** The limits of the texts and of the pace. `null` is no limit. */
export interface RuleLimits {
  /** The projected text, in characters. */
  textMaxChars: number | null;
  keyPointsMin: number | null;
  keyPointsMax: number | null;
  keyPointMaxChars: number | null;
  /** The study text of each slide: at least this many characters (1: it is there). */
  studyMinChars: number | null;
  /** The study text at most this many words for each minute of the slide. */
  studyWordsPerMinute: number | null;
  /** The longest run of passive moves in a row. */
  maxPassiveStreak: number | null;
}

/** Whether a limit is a ceiling or a floor: the teacher may only move it the looser way. */
export const LIMIT_DIRECTIONS: Record<keyof RuleLimits, 'max' | 'min'> = {
  textMaxChars: 'max',
  keyPointsMin: 'min',
  keyPointsMax: 'max',
  keyPointMaxChars: 'max',
  studyMinChars: 'min',
  studyWordsPerMinute: 'max',
  maxPassiveStreak: 'max',
};

const MEASURE_DIRECTIONS: Record<
  'slidesMin' | 'slidesMax' | 'minutesMin' | 'minutesMax',
  'max' | 'min'
> = {
  slidesMin: 'min',
  slidesMax: 'max',
  minutesMin: 'min',
  minutesMax: 'max',
};

/**
 * The teacher's own rules, only advice, invisible to the other teachers (LEZ-24): their places and «the
 * works of the territory first», the length of the study text, the «incursions» into today, the textbook
 * pages on every slide. Every preset ships them empty; the teacher of arthistory brings theirs with the
 * import of their drafts (LEZ-16).
 */
export interface PersonalRules {
  /** Names of places (a town, a region, a museum): a slide naming one is a work of the territory. */
  places: string[];
  /** The works of the territory get their minutes before the others. */
  localFirst: boolean;
  /** The study text the teacher expects, in characters, on a slide with a card and on the others. */
  studyChars: { withCard: number | null; withoutCard: number | null };
  /** At least this many slides with «Il guizzo», the link to today. */
  incursions: number | null;
  /** Every slide names its textbook pages (or says it is not in the book). */
  pagesRequired: boolean;
}

export interface LessonRules {
  /** The preset these rules come from. */
  preset: string;
  label: string;
  sections: SectionRule[];
  moves: MoveRule[];
  /** By kind of lesson; a kind not listed is measured as `lesson`. */
  measures: Record<string, Measure>;
  limits: RuleLimits;
  cardTemplates: CardTemplate[];
  /** The competences a pause may train (empty: any). */
  competences: string[];
  /** The subjects offered for «Altre materie» (empty: free text). A school fills them (LEZ-39). */
  otherSubjects: string[];
  /** Advice turned off. A check not listed is on. */
  checks: Partial<Record<string, LessonCheckLevel>>;
  personal: PersonalRules;
}

/** What the school layer may change (LEZ-39). */
export interface SchoolRulesLayer {
  sections?: SectionRule[];
  moves?: MoveRule[];
  measures?: Partial<Record<string, Partial<Measure>>>;
  limits?: Partial<RuleLimits>;
  cardTemplates?: CardTemplate[];
  competences?: string[];
  otherSubjects?: string[];
  checks?: Partial<Record<string, LessonCheckLevel>>;
}

/** What the teacher layer may change: only looser, plus their personal rules. */
export interface TeacherRulesLayer {
  measures?: Partial<Record<string, Partial<Measure>>>;
  limits?: Partial<RuleLimits>;
  checks?: Partial<Record<string, LessonCheckLevel>>;
  personal?: PersonalRules;
}

export interface Preset {
  id: string;
  label: string;
  rules: LessonRules;
}

function emptyPersonal(): PersonalRules {
  return {
    places: [],
    localFirst: false,
    studyChars: { withCard: null, withoutCard: null },
    incursions: null,
    pagesRequired: false,
  };
}

/** «Scheda»: a card for any subject — a title, a subtitle, three free fields. */
const SCHEDA: CardTemplate = {
  id: 'scheda',
  label: 'Scheda',
  fields: [
    { key: 'title', label: 'Titolo', type: 'short', projected: true, required: true, options: [] },
    {
      key: 'subtitle',
      label: 'Sottotitolo',
      type: 'short',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'field1',
      label: 'Campo 1',
      type: 'long',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'field2',
      label: 'Campo 2',
      type: 'long',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'field3',
      label: 'Campo 3',
      type: 'long',
      projected: true,
      required: false,
      options: [],
    },
  ],
  readingLevels: [],
  photos: { field: null, minimum: 0, byValue: {} },
  dateField: null,
};

/**
 * «Opera»: the card of a work of art, as in arthistory. Three reading levels (what is seen, how it is
 * made, what it means); a sculpture and a building ask three photos, the other works one.
 */
const OPERA: CardTemplate = {
  id: 'opera',
  label: 'Opera',
  fields: [
    { key: 'title', label: 'Titolo', type: 'short', projected: true, required: true, options: [] },
    { key: 'author', label: 'Autore', type: 'short', projected: true, required: true, options: [] },
    { key: 'date', label: 'Data', type: 'date', projected: true, required: false, options: [] },
    {
      key: 'technique',
      label: 'Tecnica',
      type: 'short',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'size',
      label: 'Dimensioni',
      type: 'short',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'location',
      label: 'Collocazione',
      type: 'short',
      projected: true,
      required: false,
      options: [],
    },
    {
      key: 'description',
      label: 'Descrizione',
      type: 'long',
      projected: false,
      required: true,
      options: [],
    },
    {
      key: 'analysis',
      label: 'Analisi',
      type: 'long',
      projected: false,
      required: true,
      options: [],
    },
    {
      key: 'meaning',
      label: 'Significato',
      type: 'long',
      projected: false,
      required: true,
      options: [],
    },
    {
      key: 'reception',
      label: 'Accoglienza',
      type: 'long',
      projected: false,
      required: false,
      options: [],
    },
    {
      key: 'genre',
      label: 'Genere',
      type: 'choice',
      projected: false,
      required: false,
      options: ['pittura', 'scultura', 'architettura', 'altro'],
    },
  ],
  readingLevels: [
    { id: 'what', label: 'Che cosa si vede', fields: ['description'] },
    { id: 'how', label: 'Come è fatta', fields: ['analysis'] },
    { id: 'why', label: 'Che cosa vuol dire', fields: ['meaning'] },
  ],
  photos: { field: 'genre', minimum: 1, byValue: { scultura: 3, architettura: 3 } },
  dateField: 'date',
};

const MOVES: MoveRule[] = [
  {
    id: 'explain',
    label: 'Espongo',
    hint: 'Parli tu, la classe ascolta. Se sfori di molto, spezza con una domanda.',
    register: 'passive',
  },
  {
    id: 'ask',
    label: 'Domando',
    hint: 'Una domanda aperta alla classe. Conta cinque secondi di silenzio prima di rispondere tu.',
    register: 'active',
  },
  {
    id: 'compare',
    label: 'Confronto',
    hint: 'Due cose una accanto all’altra: che cosa è uguale, che cosa è cambiato, perché.',
    register: 'active',
  },
  {
    id: 'observe',
    label: 'Osservazione guidata',
    hint: 'Silenzio, si guarda soltanto. Poi si descrive, prima di spiegare.',
    register: 'active',
  },
  {
    id: 'video',
    label: 'Video',
    hint: 'Una clip breve. Di’ prima che cosa cercare, altrimenti si guarda e basta.',
    register: 'passive',
  },
  {
    id: 'activity',
    label: 'Attività',
    hint: 'Lavora la classe: a coppie o sul quaderno. Tu giri fra i banchi.',
    register: 'active',
  },
  {
    id: 'change_of_pace',
    label: 'Cambio di passo',
    hint: 'Un aneddoto, una digressione, un aggancio al presente: serve a respirare, non è tempo perso.',
    register: 'passive',
  },
  {
    id: 'check',
    label: 'Verifica al volo',
    hint: 'Tre domande secche per sapere se la classe ti sta seguendo davvero.',
    register: 'active',
  },
];

const GENERIC: LessonRules = {
  preset: 'generic',
  label: 'Generico',
  sections: [
    { id: 'apertura', label: 'Apertura', phase: 1, min: null, max: 1, card: null },
    { id: 'contenuto', label: 'Contenuto', phase: 2, min: 1, max: null, card: null },
    { id: 'attivita', label: 'Attività', phase: 2, min: null, max: null, card: null },
    { id: 'verifica', label: 'Verifica', phase: 3, min: null, max: null, card: null },
    { id: 'sintesi', label: 'Sintesi', phase: 3, min: null, max: 2, card: null },
  ],
  moves: MOVES,
  measures: {
    lesson: {
      slidesMin: 5,
      slidesMax: 18,
      minutesMin: 30,
      minutesMax: 55,
      sectionOrder: true,
      sectionCounts: true,
    },
    rapid: {
      slidesMin: 3,
      slidesMax: 10,
      minutesMin: 10,
      minutesMax: 30,
      sectionOrder: false,
      sectionCounts: false,
    },
  },
  limits: {
    textMaxChars: 900,
    keyPointsMin: 0,
    keyPointsMax: 5,
    keyPointMaxChars: 140,
    studyMinChars: 1,
    studyWordsPerMinute: 150,
    maxPassiveStreak: 2,
  },
  cardTemplates: [SCHEDA],
  competences: [],
  otherSubjects: [],
  checks: {},
  personal: emptyPersonal(),
};

/**
 * History of art, from the method of arthistory without its teacher's own habits: no places, no adopted
 * textbook, no subjects of a school type (those are personal rules or school parameters).
 */
const STORIA_ARTE: LessonRules = {
  preset: 'storia-arte',
  label: 'Storia dell’arte',
  sections: [
    { id: 'apertura', label: 'Aggancio', phase: 1, min: null, max: 1, card: null },
    { id: 'contesto', label: 'Contesto', phase: 2, min: null, max: 3, card: null },
    { id: 'artista', label: 'Artista', phase: 3, min: null, max: null, card: null },
    { id: 'opera', label: 'Opera', phase: 3, min: 1, max: null, card: 'opera' },
    { id: 'confronto', label: 'Confronto', phase: 3, min: null, max: null, card: null },
    { id: 'tappa', label: 'Tappa', phase: 3, min: null, max: null, card: null },
    { id: 'significato', label: 'Significato', phase: 4, min: null, max: 4, card: null },
    { id: 'oggi', label: 'Oggi', phase: 5, min: null, max: 3, card: null },
    { id: 'itinerario', label: 'Itinerario', phase: 6, min: null, max: 1, card: null },
  ],
  moves: MOVES,
  measures: {
    lesson: {
      slidesMin: 8,
      slidesMax: 18,
      minutesMin: 35,
      minutesMax: 55,
      sectionOrder: true,
      sectionCounts: true,
    },
    rapid: {
      slidesMin: 5,
      slidesMax: 10,
      minutesMin: 15,
      minutesMax: 30,
      sectionOrder: false,
      sectionCounts: false,
    },
  },
  limits: {
    textMaxChars: 650,
    keyPointsMin: 2,
    keyPointsMax: 4,
    keyPointMaxChars: 120,
    studyMinChars: 500,
    studyWordsPerMinute: 120,
    maxPassiveStreak: 2,
  },
  cardTemplates: [SCHEDA, OPERA],
  competences: [
    'LETTURA_OPERA',
    'CRONOLOGIA',
    'LESSICO',
    'CONTESTO',
    'TERRITORIO',
    'COLLEGAMENTI',
    'ESPOSIZIONE',
  ],
  otherSubjects: [],
  checks: {},
  personal: emptyPersonal(),
};

export const PRESETS: readonly Preset[] = [
  { id: 'generic', label: GENERIC.label, rules: GENERIC },
  { id: 'storia-arte', label: STORIA_ARTE.label, rules: STORIA_ARTE },
];

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The rules of a preset, a fresh copy; an unknown preset reads as `generic`. */
export function presetRules(id: string): LessonRules {
  const preset = PRESETS.find((p) => p.id === id) ?? PRESETS[0];
  return clone((preset as Preset).rules);
}

/** The looser of two limits: no limit wins, then the higher ceiling or the lower floor. */
function looser(base: number | null, wish: number | null, direction: 'max' | 'min'): number | null {
  if (base === null || wish === null) return null;
  return direction === 'max' ? Math.max(base, wish) : Math.min(base, wish);
}

/** The lower of two levels: `off` wins. */
function lower(a: LessonCheckLevel | undefined, b: LessonCheckLevel | undefined) {
  return a === 'off' || b === 'off' ? 'off' : (a ?? b);
}

function joinChecks(
  base: LessonRules['checks'],
  layer: Partial<Record<string, LessonCheckLevel>> | undefined,
): LessonRules['checks'] {
  const out: LessonRules['checks'] = { ...base };
  for (const [code, level] of Object.entries(layer ?? {})) {
    if (!(LESSON_CHECK_LEVELS as readonly unknown[]).includes(level)) continue;
    const joined = lower(out[code], level);
    if (joined) out[code] = joined;
  }
  return out;
}

/**
 * Joins the three layers. The school replaces what it writes; the teacher only loosens: an advice off,
 * a ceiling higher, a floor lower, a section order or count no longer asked. A check needed to publish
 * stays whatever a layer writes (`checkDeck` ignores its level).
 */
export function resolveRules(
  preset: string | LessonRules,
  school?: SchoolRulesLayer | null,
  teacher?: TeacherRulesLayer | null,
): LessonRules {
  const rules = typeof preset === 'string' ? presetRules(preset) : clone(preset);

  if (school) {
    if (school.sections) rules.sections = clone(school.sections);
    if (school.moves) rules.moves = clone(school.moves);
    if (school.cardTemplates) rules.cardTemplates = clone(school.cardTemplates);
    if (school.competences) rules.competences = [...school.competences];
    if (school.otherSubjects) rules.otherSubjects = [...school.otherSubjects];
    for (const [key, value] of Object.entries(school.limits ?? {})) {
      if (key in LIMIT_DIRECTIONS && value !== undefined) {
        rules.limits[key as keyof RuleLimits] = value;
      }
    }
    for (const [kind, measure] of Object.entries(school.measures ?? {})) {
      const base = rules.measures[kind] ?? rules.measures.lesson;
      if (base && measure) rules.measures[kind] = { ...base, ...measure };
    }
    rules.checks = joinChecks(rules.checks, school.checks);
  }

  if (teacher) {
    for (const [key, value] of Object.entries(teacher.limits ?? {})) {
      const direction = LIMIT_DIRECTIONS[key as keyof RuleLimits];
      if (!direction || value === undefined) continue;
      const k = key as keyof RuleLimits;
      rules.limits[k] = looser(rules.limits[k], value, direction);
    }
    for (const [kind, measure] of Object.entries(teacher.measures ?? {})) {
      const base = rules.measures[kind] ?? rules.measures.lesson;
      if (!base || !measure) continue;
      const next: Measure = { ...base };
      for (const [key, direction] of Object.entries(MEASURE_DIRECTIONS)) {
        const k = key as keyof typeof MEASURE_DIRECTIONS;
        const wish = measure[k];
        if (wish !== undefined) next[k] = looser(base[k], wish, direction);
      }
      if (measure.sectionOrder === false) next.sectionOrder = false;
      if (measure.sectionCounts === false) next.sectionCounts = false;
      rules.measures[kind] = next;
    }
    rules.checks = joinChecks(rules.checks, teacher.checks);
    if (teacher.personal) rules.personal = { ...emptyPersonal(), ...clone(teacher.personal) };
  }

  return rules;
}
