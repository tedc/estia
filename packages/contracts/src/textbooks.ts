import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ADOPTION_KINDS = ['new_adoption', 'confirmation'] as const;
export const ADOPTION_STATUSES = ['proposed', 'approved', 'rejected'] as const;

export const ProposeAdoptionSchema = z.object({
  /** The school year the book is used in. */
  schoolYearId: idOf('schoolYear'),
  level: z.number().int().min(1).max(5),
  section: z.string().trim().min(1).max(10),
  courseId: idOf('course').optional(),
  subjectId: idOf('subject'),
  kind: z.enum(ADOPTION_KINDS),
  /** ISBN-10 or ISBN-13, with or without hyphens: checked, kept as ISBN-13. */
  isbn: z.string().trim().min(10).max(17),
  title: z.string().trim().min(2).max(300),
  authors: z.string().trim().min(2).max(300),
  publisher: z.string().trim().min(2).max(200),
  priceCents: z.number().int().min(0).max(100_000).optional(),
  required: z.boolean().default(true),
});

export const DecideAdoptionSchema = z
  .object({
    status: z.enum(['approved', 'rejected']),
    decidedOn: DateSchema,
    /** The decision of the teachers' board, e.g. «Delibera n. 12 del 15/05/2027». */
    reference: z.string().trim().min(3).max(300).optional(),
    /**
     * The deliberation in the register: an approved one of the teachers' board. When given, the
     * reference is taken from it.
     */
    deliberationId: idOf('deliberation').optional(),
  })
  .refine((v) => v.reference !== undefined || v.deliberationId !== undefined, {
    message: 'reference or deliberationId is required',
    path: ['reference'],
  });

export const AdoptionSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  level: z.number(),
  section: z.string(),
  courseId: z.string().nullable(),
  subjectId: z.string(),
  subjectName: z.string(),
  kind: z.enum(ADOPTION_KINDS),
  isbn: z.string(),
  title: z.string(),
  authors: z.string(),
  publisher: z.string(),
  priceCents: z.number().nullable(),
  required: z.boolean(),
  status: z.enum(ADOPTION_STATUSES),
  decidedOn: z.string().nullable(),
  decisionReference: z.string().nullable(),
  decisionDeliberationId: z.string().nullable(),
  cancellation: CancellationSchema,
});

export const ClassBookListSchema = z.object({
  classGroupId: z.string(),
  books: z.array(AdoptionSchema),
  /** The required books, in cents. */
  totalCents: z.number(),
  /** The cap of the class's year of course, if the school set one. */
  capCents: z.number().nullable().optional(),
  /** Above the cap: the teachers' board must motivate it. */
  overCap: z.boolean().optional(),
  /** Above the cap and the share it may be exceeded by: the list must change. */
  overTolerance: z.boolean().optional(),
  /** Required books without a price: the total may be short. */
  unpricedBooks: z.number().optional(),
});

/** What the books of each class of a year cost, proposals included, against the caps. */
export const TextbookCostsSchema = z.array(
  z.object({
    classGroupId: z.string(),
    level: z.number(),
    section: z.string(),
    totalCents: z.number(),
    capCents: z.number().nullable(),
    overCap: z.boolean(),
    overTolerance: z.boolean(),
    unpricedBooks: z.number(),
  }),
);
export type TextbookCosts = z.infer<typeof TextbookCostsSchema>;

// Kept in sync with packages/domain/src/textbooks.ts (a test in apps/api checks it).
export const TEXTBOOK_EXPORT_SEPARATORS = ['semicolon', 'comma', 'tab'] as const;

/**
 * The school's choices on publishing its adopted books (TXT-4): the lists by class on the public
 * page (`published`), with the prices and the recommended books, and the separator of the CSV of
 * the adoptions for booksellers, publishers and the communication of the adoptions.
 */
export const TextbookPublicationSettingsSchema = z.object({
  published: z.boolean(),
  showPrices: z.boolean(),
  showRecommended: z.boolean(),
  exportSeparator: z.enum(TEXTBOOK_EXPORT_SEPARATORS),
});
export type TextbookPublicationSettings = z.infer<typeof TextbookPublicationSettingsSchema>;

export const PublicTextbooksQuerySchema = z.object({
  /** The school year of use; the latest one with adopted books when absent. */
  schoolYearId: idOf('schoolYear').optional(),
});
export type PublicTextbooksQuery = z.infer<typeof PublicTextbooksQuerySchema>;

/** The adopted books by class on the school's public page: the books only, never people. */
export const PublicTextbooksSchema = z.object({
  school: z.object({ name: z.string(), ministryCode: z.string() }),
  /** `false`: the school does not publish its lists here (`classes` is empty). */
  published: z.boolean(),
  showPrices: z.boolean(),
  /** The school years with adopted books, latest first. */
  years: z.array(z.object({ id: z.string(), label: z.string() })),
  schoolYearId: z.string().nullable(),
  classes: z.array(
    z.object({
      level: z.number(),
      section: z.string(),
      courseName: z.string().nullable(),
      books: z.array(
        z.object({
          subjectName: z.string(),
          kind: z.enum(ADOPTION_KINDS),
          isbn: z.string(),
          title: z.string(),
          authors: z.string(),
          publisher: z.string(),
          priceCents: z.number().nullable(),
          required: z.boolean(),
        }),
      ),
      /** The required books, `null` when the school does not publish the prices. */
      totalCents: z.number().nullable(),
    }),
  ),
});
export type PublicTextbooks = z.infer<typeof PublicTextbooksSchema>;

export type ProposeAdoption = z.infer<typeof ProposeAdoptionSchema>;
export type DecideAdoption = z.infer<typeof DecideAdoptionSchema>;
export type Adoption = z.infer<typeof AdoptionSchema>;
export type ClassBookList = z.infer<typeof ClassBookListSchema>;
