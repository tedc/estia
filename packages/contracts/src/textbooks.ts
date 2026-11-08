import { z } from 'zod';
import { CancellationSchema, DateSchema, idOf } from './common';

// Kept in sync with packages/domain/src/vocabulary.ts (a test in apps/api checks it).
export const ADOPTION_KINDS = ['new_adoption', 'confirmation'] as const;
export const ADOPTION_STATUSES = ['proposed', 'approved', 'rejected'] as const;
export const TEXTBOOK_FORMATS = ['print_with_digital', 'mixed', 'digital'] as const;
/** Where the books of a class stand against the cap; clients tolerate values they do not know. */
export const CAP_VERDICTS = [
  'no_cap',
  'within',
  'covered',
  'needs_motivation',
  'over_tolerance',
] as const;

export const ProposeAdoptionSchema = z.object({
  /** The school year the book is used in. */
  schoolYearId: idOf('schoolYear'),
  level: z.number().int().min(1).max(5),
  section: z.string().trim().min(1).max(10),
  courseId: idOf('course').optional(),
  subjectId: idOf('subject'),
  kind: z.enum(ADOPTION_KINDS),
  /** Printed with digital content (tipo a, the default), mixed (b), digital only (c). */
  format: z.enum(TEXTBOOK_FORMATS).default('print_with_digital'),
  /** ISBN-10 or ISBN-13, with or without hyphens: checked, kept as ISBN-13. */
  isbn: z.string().trim().min(10).max(17),
  title: z.string().trim().min(2).max(300),
  authors: z.string().trim().min(2).max(300),
  publisher: z.string().trim().min(2).max(200),
  priceCents: z.number().int().min(0).max(100_000).optional(),
  required: z.boolean().default(true),
  /** The digital version or the platform of the publisher: an https:// link (TXT-2). */
  digitalUrl: z.string().trim().min(10).max(500).optional(),
});

/** The digital link of an adoption, changed even after the decision: `null` removes it. */
export const SetDigitalLinkSchema = z.object({
  digitalUrl: z.string().trim().min(10).max(500).nullable(),
});

/** The activation code of a book, kept by the student or the family: `null` removes it. */
export const SetActivationCodeSchema = z.object({
  code: z.string().trim().min(1).max(100).nullable(),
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
  format: z.enum(TEXTBOOK_FORMATS),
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
  /** The digital version or the platform of the publisher (TXT-2); absent from older servers. */
  digitalUrl: z.string().nullable().optional(),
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

/**
 * What the books of each class of a year cost, proposals included, against the caps: the
 * prospect by year of course and course of study the teachers' board deliberates on (TXT-1).
 */
export const TextbookCostsSchema = z.array(
  z.object({
    classGroupId: z.string(),
    level: z.number(),
    section: z.string(),
    courseId: z.string().nullable().optional(),
    courseName: z.string().nullable().optional(),
    totalCents: z.number(),
    /** The cap applied: the one of the year of course, lowered by the format of the books. */
    capCents: z.number().nullable(),
    /** The cap of the year of course before the reduction for the format. */
    baseCapCents: z.number().nullable().optional(),
    /** The reduction applied because every required book is mixed or digital, in percent. */
    reductionPercent: z.number().optional(),
    /** How much the required books cost above the applied cap, in cents (0 within it). */
    excessCents: z.number().optional(),
    overCap: z.boolean(),
    overTolerance: z.boolean(),
    verdict: z.enum(CAP_VERDICTS).optional(),
    /** The motivated deliberation recorded for the year of course and course, if any. */
    motivationId: z.string().nullable().optional(),
    motivationReference: z.string().nullable().optional(),
    unpricedBooks: z.number(),
  }),
);
export type TextbookCosts = z.infer<typeof TextbookCostsSchema>;

/**
 * The motivated deliberation of the teachers' board that lets the books of a year of course go
 * over the cap within the tolerance: for one course of study or, without it, for every one.
 */
export const RecordCapMotivationSchema = z
  .object({
    schoolYearId: idOf('schoolYear'),
    level: z.number().int().min(1).max(5),
    courseId: idOf('course').optional(),
    /** Why the books cost more (Italian, for the deliberation and the families). */
    motivation: z.string().trim().min(10).max(2000),
    reference: z.string().trim().min(3).max(300).optional(),
    deliberationId: idOf('deliberation').optional(),
  })
  .refine((v) => v.reference !== undefined || v.deliberationId !== undefined, {
    message: 'reference or deliberationId is required',
    path: ['reference'],
  });

export const CapMotivationSchema = z.object({
  id: z.string(),
  schoolYearId: z.string(),
  level: z.number(),
  courseId: z.string().nullable(),
  motivation: z.string(),
  reference: z.string(),
  deliberationId: z.string().nullable(),
  cancellation: CancellationSchema,
});

export type RecordCapMotivation = z.infer<typeof RecordCapMotivationSchema>;
export type CapMotivation = z.infer<typeof CapMotivationSchema>;

/**
 * The books of a student's class for the student and the family (TXT-2): the approved list as the
 * school shows it, with the activation code each book has, visible only to the student and the
 * family (`null` for the staff).
 */
export const StudentBookListSchema = z.object({
  studentId: z.string(),
  /** The class the student is in today; `null` when not enrolled: no books. */
  classGroupId: z.string().nullable(),
  books: z.array(AdoptionSchema.extend({ activationCode: z.string().nullable() })),
  /** The required books, in cents. */
  totalCents: z.number(),
  /** The recommended books shown, in cents. */
  recommendedTotalCents: z.number(),
  /** Books shown without a price: the totals may be short. */
  unpricedBooks: z.number(),
  /** Whether the person may save the activation codes (the student or the family, if the school allows it). */
  canSaveCodes: z.boolean(),
});

export type ProposeAdoption = z.infer<typeof ProposeAdoptionSchema>;
export type SetDigitalLink = z.infer<typeof SetDigitalLinkSchema>;
export type SetActivationCode = z.infer<typeof SetActivationCodeSchema>;
export type StudentBookList = z.infer<typeof StudentBookListSchema>;
export type DecideAdoption = z.infer<typeof DecideAdoptionSchema>;
export type Adoption = z.infer<typeof AdoptionSchema>;
export type ClassBookList = z.infer<typeof ClassBookListSchema>;
