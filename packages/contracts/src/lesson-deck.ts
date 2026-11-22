import { z } from 'zod';

/**
 * The content of a presentation of «Lezioni», file version 1 (docs/formats/lezioni.md): what the drawer
 * of the teacher (TOOL-48) validates for the genre `lesson_deck`. It reads like `fromFile` of
 * `packages/lesson-deck` after its `migrate` (a test of that package keeps the two in step): missing
 * texts and lists are empty, a missing licence is `unknown`, a missing basis `none`, unknown keys are
 * dropped. Enumerations are open: a value this version does not know is kept as a string, and clients
 * tolerate it. The lists are the same as `packages/lesson-deck/src/model.ts` (a value is added at the
 * end, never renamed).
 */

export const LESSON_DECK_FORMAT = 1;
export const LESSON_DECK_KINDS = ['lesson', 'rapid'] as const;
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
export const LESSON_IMAGE_SOURCES = ['attachment', 'commons', 'url', 'embedded'] as const;
export const LESSON_IMAGE_LICENCES = [
  'public_domain',
  'cc0',
  'cc_by',
  'cc_by_sa',
  'own',
  'all_rights_reserved',
  'unknown',
] as const;
export const LESSON_IMAGE_BASES = ['licence', 'art70bis', 'none'] as const;
export const LESSON_IMAGE_ORIGINS = ['publisher_plate', 'commons', 'teacher_photo', 'web'] as const;
export const LESSON_IMAGE_PICKERS = ['teacher', 'agent'] as const;
export const LESSON_PAUSE_KINDS = ['closed', 'open'] as const;
export const LESSON_GAME_KINDS = ['cards', 'timeline', 'points'] as const;
export const LESSON_GAME_TONES = ['neutral', 'orange', 'gold', 'green'] as const;
export const LESSON_TIMELINE_ROWS = ['above', 'below'] as const;
export const LESSON_CARD_FIELD_TYPES = ['short', 'long', 'date', 'choice'] as const;

/** A known value or any other non-empty string (written by a newer version). */
function open<const T extends readonly [string, ...string[]]>(values: T) {
  return z.union([z.enum(values), z.string().min(1)]);
}

const text = () => z.string().default('');
const texts = () => z.array(z.string()).default([]);
const flag = () => z.boolean().default(false);
const imageIndex = () => z.number().int().min(0).nullable().default(null);

export const LessonImageSchema = z.object({
  source: open(LESSON_IMAGE_SOURCES),
  ref: z.string().min(1),
  caption: text(),
  pickedBy: open(LESSON_IMAGE_PICKERS).nullable().default(null),
  licence: open(LESSON_IMAGE_LICENCES).default('unknown'),
  basis: open(LESSON_IMAGE_BASES).default('none'),
  origin: open(LESSON_IMAGE_ORIGINS).nullable().default(null),
  author: text(),
  attribution: text(),
  citation: text(),
});

export const LessonSlideCardSchema = z.object({
  template: z.string().min(1),
  fields: z.record(z.string(), z.string()).default({}),
});

export const LessonResourceSchema = z.object({ title: text(), url: z.string().min(1) });

export const LessonPauseSchema = z.object({
  kind: open(LESSON_PAUSE_KINDS),
  question: text(),
  options: texts(),
  correct: z.number().int().min(0).nullable().default(null),
  answer: text(),
  competence: z.string().min(1).nullable().default(null),
});

export const LessonGameSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('cards'),
    question: text(),
    vote: flag(),
    cards: z
      .array(
        z.object({
          image: imageIndex(),
          label: text(),
          title: text(),
          text: text(),
          tone: open(LESSON_GAME_TONES).default('neutral'),
        }),
      )
      .default([]),
  }),
  z.object({
    kind: z.literal('timeline'),
    question: text(),
    stops: z
      .array(
        z.object({
          year: text(),
          title: text(),
          text: text(),
          image: imageIndex(),
          row: open(LESSON_TIMELINE_ROWS).nullable().default(null),
        }),
      )
      .default([]),
  }),
  z.object({
    kind: z.literal('points'),
    question: text(),
    points: z
      .array(
        z.object({
          x: z.number().min(0).max(100),
          y: z.number().min(0).max(100),
          title: text(),
          text: text(),
        }),
      )
      .default([]),
  }),
]);

/** Never on the wall, never in the handout, never to students: only the teacher reads them. */
export const LessonSlideNotesSchema = z.object({
  study: text(),
  private: z
    .object({
      direction: text(),
      spoken: text(),
      questions: z.array(z.object({ q: text(), a: text() })).default([]),
      dates: texts(),
      further: texts(),
      links: texts(),
    })
    .prefault({}),
  pages: text(),
});

export const LessonSlideSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  section: text(),
  title: text(),
  move: open(LESSON_SLIDE_MOVES).nullable().default(null),
  minutes: z.number().min(0).nullable().default(null),
  hidden: flag(),
  text: text(),
  keyPoints: texts(),
  card: LessonSlideCardSchema.nullable().default(null),
  images: z.array(LessonImageSchema).default([]),
  deferCaption: flag(),
  otherSubjects: text(),
  today: text(),
  resources: z.array(LessonResourceSchema).default([]),
  pause: LessonPauseSchema.nullable().default(null),
  game: LessonGameSchema.nullable().default(null),
  notes: LessonSlideNotesSchema.prefault({}),
});

export const LessonDeckSchema = z
  .object({
    format: z.literal(LESSON_DECK_FORMAT),
    deckId: z.string().min(1).optional(),
    basedOn: z.number().int().min(1).optional(),
    title: text(),
    summary: text(),
    thread: text(),
    kind: open(LESSON_DECK_KINDS).default('lesson'),
    subject: z.string().nullable().default(null),
    schoolLevel: z.string().nullable().default(null),
    year: z.number().int().min(1).nullable().default(null),
    pages: z.string().nullable().default(null),
    homework: text(),
    preset: z.string().min(1).default('generic'),
    slides: z.array(LessonSlideSchema).default([]),
  })
  .superRefine((deck, ctx) => {
    const seen = new Set<string>();
    deck.slides.forEach((s, i) => {
      if (seen.has(s.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['slides', i, 'id'],
          message: `«${s.id}» è già l'id di un'altra slide`,
        });
      }
      seen.add(s.id);
    });
  });
export type LessonDeckContent = z.infer<typeof LessonDeckSchema>;

/** A card template (LEZ-3, LEZ-31): data, never code. */
export const CardTemplateSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  fields: z.array(
    z.object({
      key: z.string().min(1),
      label: z.string(),
      type: open(LESSON_CARD_FIELD_TYPES),
      projected: z.boolean(),
      required: z.boolean(),
      options: z.array(z.string()),
    }),
  ),
  readingLevels: z.array(
    z.object({ id: z.string().min(1), label: z.string(), fields: z.array(z.string()) }),
  ),
  photos: z.object({
    field: z.string().nullable(),
    minimum: z.number().int().min(0),
    byValue: z.record(z.string(), z.number().int().min(0)),
  }),
  dateField: z.string().nullable(),
});
export type CardTemplateContent = z.infer<typeof CardTemplateSchema>;

/** Who reads a projection: the board in the classroom, the students, the families (LEZ-2, LEZ-19). */
export const LESSON_AUDIENCES = ['wall', 'students', 'families'] as const;

/**
 * A presentation as the wall, the students or the families see it (`projectDeck` of
 * `packages/lesson-deck`): strict at every level, so a field more (a note that slipped through) fails the
 * validation. It has no field of the notes at all: no study text, no private notes, no textbook pages.
 */
const ProjectedImageSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('image'),
    source: z.string(),
    ref: z.string(),
    caption: z.string(),
    licence: z.enum(LESSON_IMAGE_LICENCES),
    basis: z.enum(LESSON_IMAGE_BASES),
    origin: z.string().nullable(),
    author: z.string(),
    attribution: z.string(),
    citation: z.string(),
  }),
  z.strictObject({
    kind: z.literal('placeholder'),
    caption: z.string(),
    reason: z.literal('art70bis'),
  }),
]);

const ProjectedGameSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('cards'),
    question: z.string(),
    vote: z.boolean(),
    cards: z.array(
      z.strictObject({
        image: z.number().int().min(0).nullable(),
        label: z.string(),
        title: z.string(),
        text: z.string(),
        tone: z.string(),
      }),
    ),
  }),
  z.strictObject({
    kind: z.literal('timeline'),
    question: z.string(),
    stops: z.array(
      z.strictObject({
        year: z.string(),
        title: z.string(),
        text: z.string(),
        image: z.number().int().min(0).nullable(),
        row: z.string().nullable(),
      }),
    ),
  }),
  z.strictObject({
    kind: z.literal('points'),
    question: z.string(),
    points: z.array(
      z.strictObject({ x: z.number(), y: z.number(), title: z.string(), text: z.string() }),
    ),
  }),
]);

export const ProjectedSlideSchema = z.strictObject({
  id: z.string(),
  section: z.string(),
  title: z.string(),
  move: z.string().nullable(),
  minutes: z.number().nullable(),
  text: z.string(),
  keyPoints: z.array(z.string()),
  card: z
    .strictObject({ template: z.string(), fields: z.record(z.string(), z.string()) })
    .nullable(),
  images: z.array(ProjectedImageSchema),
  otherSubjects: z.string(),
  today: z.string(),
  resources: z.array(z.strictObject({ title: z.string(), url: z.string() })),
  pause: z
    .strictObject({
      kind: z.string(),
      question: z.string(),
      options: z.array(z.string()),
      correct: z.number().int().min(0).nullable(),
      answer: z.string(),
      competence: z.string().nullable(),
    })
    .nullable(),
  game: ProjectedGameSchema.nullable(),
});

export const ProjectedDeckSchema = z.strictObject({
  audience: z.enum(LESSON_AUDIENCES),
  title: z.string(),
  summary: z.string(),
  thread: z.string(),
  kind: z.string(),
  subject: z.string().nullable(),
  schoolLevel: z.string().nullable(),
  year: z.number().int().nullable(),
  homework: z.string(),
  slides: z.array(ProjectedSlideSchema),
});
export type ProjectedDeckContent = z.infer<typeof ProjectedDeckSchema>;
