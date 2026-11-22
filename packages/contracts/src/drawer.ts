import { z } from 'zod';
import { CancellationSchema, idOf } from './common';

/**
 * The teacher's drawer (TOOL-48): prove, lezioni, appunti e mappe of one teacher in one school,
 * read only by that teacher. Kept in sync with packages/domain/src/vocabulary.ts (a test in
 * apps/api checks it): add genres at the end, never rename; responses carry plain strings and
 * clients tolerate unknown genres.
 */
export const DRAWER_GENRES = ['test_paper', 'lesson_deck', 'note', 'concept_map'] as const;
export const DrawerGenreSchema = z.enum(DRAWER_GENRES);
export type DrawerGenre = z.infer<typeof DrawerGenreSchema>;

/** The envelope every tool writes (`packages/tool-kit/src/document.ts`). */
const toolFile = <T extends string>(tool: T) =>
  z.object({
    format: z.literal('estia-tool'),
    tool: z.literal(tool),
    version: z.number().int().min(1).max(1000),
    savedAt: z.string().max(40).optional(),
    data: z.record(z.string(), z.unknown()),
  });

/**
 * The work inside the file of «Verifica» from its version 2 (`apps/verifica/src/work.ts`): the
 * paper, the grid, the scale, the anonymous corrections, the drawer item it came from. Checked in
 * its shape here; the tool reads every field with `parsePaper` of `packages/test-paper`.
 */
const AssessmentWorkSchema = z.looseObject({
  paper: z.looseObject({
    header: z.looseObject({ title: z.string().max(5000) }),
    sections: z
      .array(
        z.looseObject({
          id: z.string().max(10),
          exercises: z
            .array(z.looseObject({ id: z.string().max(10), kind: z.string().max(40) }))
            .max(200),
        }),
      )
      .max(30),
    layout: z.looseObject({}),
    seed: z
      .number()
      .int()
      .min(0)
      .max(2 ** 31),
  }),
  grid: z.looseObject({}),
  scale: z.looseObject({}),
  corrections: z.array(z.looseObject({})).max(500),
  drawer: z.object({ itemId: idOf('drawerItem'), basedOn: z.number().int().min(1) }).nullish(),
});

/** The content of a `test_paper` version: the file of «Verifica» as it is, with its version. */
export const TestPaperFileSchema = toolFile('assessment').superRefine((file, ctx) => {
  if (file.version < 2) return;
  const work = AssessmentWorkSchema.safeParse(file.data);
  if (!work.success)
    for (const issue of work.error.issues)
      ctx.addIssue({ ...issue, path: ['data', ...issue.path] } as never);
});

const LessonImageRefSchema = z.looseObject({
  source: z.string().min(1).max(40),
  ref: z.string().min(1).max(2000),
  pickedBy: z.string().max(40).nullish(),
});

/**
 * The content of a `lesson_deck` version: a presentation of «Lezioni», file v1
 * (docs/plans/2026-11-21-lezioni.md §4). MINIMAL STAND-IN, LEZ-6: the full schema is
 * `LessonDeckSchema` of LEZ-1 (`lesson-deck.ts`, built on another branch); the integrator puts that
 * one in `DRAWER_CONTENT_SCHEMAS` and keeps this name as an alias of it. Here only what the drawer
 * needs to store and merge: `format: 1`, where the file came from, slides with a stable id, once
 * each, and the images with who picked them. Other fields pass as they are.
 */
export const LessonDeckFileSchema = z
  .looseObject({
    format: z.literal(1),
    /** The drawer item the file was exported from, and its version: uploaded, it is the next one. */
    deckId: z.string().min(1).max(60).optional(),
    basedOn: z.number().int().min(1).optional(),
    title: z.string().max(500).optional(),
    slides: z
      .array(
        z.looseObject({
          id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
          images: z.array(LessonImageRefSchema).max(50).optional(),
        }),
      )
      .max(500)
      .default([]),
  })
  .superRefine((deck, ctx) => {
    const seen = new Set<string>();
    deck.slides.forEach((slide, i) => {
      if (seen.has(slide.id))
        ctx.addIssue({
          code: 'custom',
          path: ['slides', i, 'id'],
          message: `«${slide.id}» è già l'id di un'altra slide`,
        });
      seen.add(slide.id);
    });
  });
export type LessonDeckFile = z.infer<typeof LessonDeckFileSchema>;

/**
 * The schema of the content of each genre. A genre without one is known but not yet saved: its
 * card adds it (`note` TOOL-56, `concept_map` LEZ-40).
 */
export const DRAWER_CONTENT_SCHEMAS: Partial<Record<DrawerGenre, z.ZodType>> = {
  test_paper: TestPaperFileSchema,
  lesson_deck: LessonDeckFileSchema,
};

/** A field both saves changed differently: `slideId: null` is a field of the deck or the order. */
export const DrawerMergeConflictSchema = z.object({
  slideId: z.string().nullable(),
  field: z.string(),
});
export type DrawerMergeConflict = z.infer<typeof DrawerMergeConflictSchema>;

/**
 * The body of a 409 `drawer_version_conflict` for a genre that merges (`lesson_deck`): the newest
 * version and the fields to choose, slide by slide. Other genres send only code and message.
 */
export const DrawerVersionConflictSchema = z.object({
  error: z.object({
    code: z.literal('drawer_version_conflict'),
    message: z.string(),
    requestId: z.string().optional(),
    latest: z.number().optional(),
    conflicts: z.array(DrawerMergeConflictSchema).optional(),
  }),
});

/** The largest content of one version, as JSON: images are attachments (TOOL-50), not inline. */
export const DRAWER_CONTENT_MAX_BYTES = 1_000_000;

const Title = z.string().trim().min(1).max(200);
const Folder = z.string().max(700);
const Topics = z.array(z.string().max(100)).max(30);
const ClassLevel = z.number().int().min(1).max(13);
const Content = z.record(z.string(), z.unknown());

export const CreateDrawerItemSchema = z.object({
  genre: DrawerGenreSchema,
  title: Title,
  /** Levels joined by `/`: «Seconde/Romanico». Empty = no folder. */
  folder: Folder.optional(),
  classGroupId: idOf('classGroup').nullish(),
  classLevel: ClassLevel.nullish(),
  topics: Topics.default([]),
  isTemplate: z.boolean().default(false),
  /** The first version: the file of the tool of the genre. */
  content: Content,
});
export type CreateDrawerItem = z.infer<typeof CreateDrawerItemSchema>;

/** The description of an item, changed without a new version; what is left out stays. */
export const DescribeDrawerItemSchema = z
  .object({
    title: Title,
    folder: Folder.nullable(),
    classGroupId: idOf('classGroup').nullable(),
    classLevel: ClassLevel.nullable(),
    topics: Topics,
    isTemplate: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'nothing to change');
export type DescribeDrawerItem = z.infer<typeof DescribeDrawerItemSchema>;

export const NewDrawerVersionSchema = z.object({
  /** The version the teacher was working on: a newer one saved meanwhile is a conflict (409). */
  basedOn: z.number().int().min(1),
  content: Content,
});
export type NewDrawerVersion = z.infer<typeof NewDrawerVersionSchema>;

export const DuplicateDrawerItemSchema = z.object({
  title: Title.optional(),
  /** The version to copy; the latest when left out. */
  version: z.number().int().min(1).optional(),
});
export type DuplicateDrawerItem = z.infer<typeof DuplicateDrawerItemSchema>;

export const WithdrawDrawerItemSchema = z.object({
  reason: z.string().trim().min(3).max(500),
  /** Required when a version was given as the paper of an assessment: the teacher says so. */
  givenPapersAcknowledged: z.boolean().default(false),
});
export type WithdrawDrawerItem = z.infer<typeof WithdrawDrawerItemSchema>;

export const GiveDrawerPaperSchema = z.object({ assessmentId: idOf('assessment') });
export type GiveDrawerPaper = z.infer<typeof GiveDrawerPaperSchema>;

const flag = z.enum(['true', 'false']).transform((v) => v === 'true');

export const DrawerListQuerySchema = z.object({
  /** Words of the title. */
  q: z.string().trim().max(200).optional(),
  genre: DrawerGenreSchema.optional(),
  /** A folder and the folders under it. */
  folder: z.string().trim().max(700).optional(),
  classGroupId: idOf('classGroup').optional(),
  isTemplate: flag.optional(),
  /** `true`: the withdrawn items only, to find one again. */
  withdrawn: flag.default(false),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type DrawerListQuery = z.infer<typeof DrawerListQuerySchema>;

export const DrawerItemSummarySchema = z.object({
  id: z.string(),
  genre: z.string(),
  title: z.string(),
  folder: z.string().nullable(),
  classGroupId: z.string().nullable(),
  classLevel: z.number().nullable(),
  topics: z.array(z.string()),
  isTemplate: z.boolean(),
  latestVersion: z.number(),
  /**
   * How many parts the latest version has: the exercises of a test paper, the slides of a
   * presentation; null for a genre without parts (TOOL-49, the list of «Verifica»).
   */
  partCount: z.number().nullable(),
  createdAt: z.string(),
  /** When the latest version was saved. */
  updatedAt: z.string(),
  withdrawal: CancellationSchema,
});
export type DrawerItemSummary = z.infer<typeof DrawerItemSummarySchema>;

export const DrawerItemListSchema = z.object({
  items: z.array(DrawerItemSummarySchema),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
export type DrawerItemList = z.infer<typeof DrawerItemListSchema>;

export const DrawerGivenPaperSchema = z.object({
  id: z.string(),
  assessmentId: z.string(),
  attachmentId: z.string(),
  givenAt: z.string(),
  /** The attachment was withdrawn from the assessment. */
  withdrawn: z.boolean(),
});
export type DrawerGivenPaper = z.infer<typeof DrawerGivenPaperSchema>;

export const DrawerVersionSummarySchema = z.object({
  id: z.string(),
  version: z.number(),
  contentVersion: z.number(),
  sha256: z.string(),
  sizeBytes: z.number(),
  createdBy: z.string(),
  createdAt: z.string(),
  givenPapers: z.array(DrawerGivenPaperSchema),
});
export type DrawerVersionSummary = z.infer<typeof DrawerVersionSummarySchema>;

export const DrawerItemSchema = DrawerItemSummarySchema.extend({
  versions: z.array(DrawerVersionSummarySchema),
});
export type DrawerItem = z.infer<typeof DrawerItemSchema>;

export const DrawerVersionSchema = DrawerVersionSummarySchema.extend({
  itemId: z.string(),
  content: Content,
});
export type DrawerVersion = z.infer<typeof DrawerVersionSchema>;

export const DrawerSavedSchema = z.object({
  id: z.string(),
  versionId: z.string(),
  version: z.number(),
  sha256: z.string(),
  /** The content is the same as the version before (a file uploaded twice). */
  sameAsPrevious: z.boolean(),
  /** An earlier version with the same content (same fingerprint), when there is one. */
  identicalTo: z.number().nullable().optional(),
  /** Saved on an older version and merged with this newer one (genres that merge: `lesson_deck`). */
  mergedWith: z.number().nullable().optional(),
});
export type DrawerSaved = z.infer<typeof DrawerSavedSchema>;

/**
 * A presentation file uploaded (LEZ-6): with `deckId` and `basedOn` it is the next version of
 * that item, merged like a save; without, a new item. The description is for a new item only.
 */
export const UploadLessonDeckSchema = z.object({
  file: LessonDeckFileSchema,
  title: Title.optional(),
  folder: Folder.optional(),
  classGroupId: idOf('classGroup').nullish(),
  classLevel: ClassLevel.nullish(),
  topics: Topics.default([]),
});
export type UploadLessonDeck = z.infer<typeof UploadLessonDeckSchema>;

export const LessonDeckUploadedSchema = DrawerSavedSchema.extend({
  /** A new item (no `deckId` in the file) or a version of an existing one. */
  created: z.boolean(),
});
export type LessonDeckUploaded = z.infer<typeof LessonDeckUploadedSchema>;
