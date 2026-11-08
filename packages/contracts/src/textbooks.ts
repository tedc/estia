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
export type SetDigitalLink = z.infer<typeof SetDigitalLinkSchema>;
export type SetActivationCode = z.infer<typeof SetActivationCodeSchema>;
export type StudentBookList = z.infer<typeof StudentBookListSchema>;
export type DecideAdoption = z.infer<typeof DecideAdoptionSchema>;
export type Adoption = z.infer<typeof AdoptionSchema>;
export type ClassBookList = z.infer<typeof ClassBookListSchema>;

// Books lent by the school (comodato d'uso). Kept in sync with packages/domain/src/vocabulary.ts.
export const TEXTBOOK_COPY_CONDITIONS = ['new', 'good', 'worn', 'damaged', 'lost'] as const;
export const TEXTBOOK_LOAN_REQUEST_STATUSES = ['submitted', 'granted', 'refused'] as const;
export const TEXTBOOK_LOAN_CRITERIA = [
  'isee',
  'dependent_children',
  'first_year',
  'submitted_at',
] as const;
export const TEXTBOOK_LOAN_MISSING_ISEE = ['exclude', 'last'] as const;
export const TEXTBOOK_AID_KINDS = ['contribution', 'voucher'] as const;

/** A copy enters the school's stock with its inventory number and its state. */
export const CreateTextbookCopySchema = z.object({
  /** ISBN-10 or ISBN-13, with or without hyphens: checked, kept as ISBN-13. */
  isbn: z.string().trim().min(10).max(17),
  title: z.string().trim().min(2).max(300),
  /** The school's inventory number, once per school among the copies in the stock. */
  inventoryNumber: z.string().trim().min(1).max(40),
  condition: z.enum(TEXTBOOK_COPY_CONDITIONS).default('good'),
  notes: z.string().trim().max(500).optional(),
});

export const TextbookCopySchema = z.object({
  id: z.string(),
  isbn: z.string(),
  title: z.string(),
  inventoryNumber: z.string(),
  condition: z.enum(TEXTBOOK_COPY_CONDITIONS),
  notes: z.string().nullable(),
  /** The loan it is out on, if any. */
  loanId: z.string().nullable(),
  /** Taken out of the stock (worn out, lost and paid), with the reason. */
  cancellation: CancellationSchema,
});

/** A family (or the student of age, or the office on paper) asks for the books on loan. */
export const CreateTextbookLoanRequestSchema = z.object({
  studentId: idOf('student'),
  /** Left out (the family does not list the years): the latest school year of the school. */
  schoolYearId: idOf('schoolYear').optional(),
  /** The ISEE of the household, in cents, if the family declares it. */
  iseeCents: z.number().int().min(0).max(100_000_000).optional(),
  dependentChildren: z.number().int().min(0).max(30).optional(),
  notes: z.string().trim().max(1000).optional(),
});

export const DecideTextbookLoanRequestSchema = z.object({
  status: z.enum(['granted', 'refused']),
  /** Why, for the family: required when refused. */
  note: z.string().trim().min(3).max(500).optional(),
});

export const TextbookLoanRequestSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  schoolYearId: z.string(),
  /** The year of course of the student's class, `null` when not in a class. */
  level: z.number().nullable(),
  iseeCents: z.number().nullable(),
  dependentChildren: z.number().nullable(),
  notes: z.string().nullable(),
  submittedAt: z.string(),
  status: z.enum(TEXTBOOK_LOAN_REQUEST_STATUSES),
  decisionNote: z.string().nullable(),
  decidedAt: z.string().nullable(),
  /** In the ranking by the school's criteria: 1 = first, shared on a tie; `null` if not admitted. */
  position: z.number().nullable(),
  admitted: z.boolean(),
  /** Why not admitted: `over_isee`, `isee_missing`. Clients tolerate new values. */
  notAdmittedReason: z.string().nullable(),
  cancellation: CancellationSchema,
});

/** The office hands a copy to a student; `dueOn` defaults from the school's return day. */
export const CreateTextbookLoanSchema = z.object({
  copyId: idOf('textbookCopy'),
  studentId: idOf('student'),
  schoolYearId: idOf('schoolYear'),
  requestId: idOf('textbookLoanRequest').optional(),
  deliveredOn: DateSchema,
  dueOn: DateSchema.optional(),
});

/** The copy comes back, with the state it comes back in (which becomes the copy's state). */
export const ReturnTextbookLoanSchema = z.object({
  returnedOn: DateSchema,
  condition: z.enum(TEXTBOOK_COPY_CONDITIONS),
  notes: z.string().trim().max(500).optional(),
});

export const TextbookLoanSchema = z.object({
  id: z.string(),
  copyId: z.string(),
  isbn: z.string(),
  title: z.string(),
  inventoryNumber: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  schoolYearId: z.string(),
  requestId: z.string().nullable(),
  deliveredOn: z.string(),
  conditionOut: z.enum(TEXTBOOK_COPY_CONDITIONS),
  dueOn: z.string(),
  returnedOn: z.string().nullable(),
  conditionIn: z.enum(TEXTBOOK_COPY_CONDITIONS).nullable(),
  returnNotes: z.string().nullable(),
  /** Still out after the day it was due. */
  overdue: z.boolean(),
  cancellation: CancellationSchema,
});

/** A contribution or a book voucher received for a student (Comune, Regione, the school). */
export const CreateTextbookAidSchema = z.object({
  studentId: idOf('student'),
  schoolYearId: idOf('schoolYear'),
  kind: z.enum(TEXTBOOK_AID_KINDS),
  amountCents: z.number().int().min(1).max(10_000_000),
  /** Who gives it, e.g. «Comune di Bari, buono libri 2026/27». */
  source: z.string().trim().min(2).max(200),
  receivedOn: DateSchema,
  reference: z.string().trim().max(200).optional(),
});

export const TextbookAidSchema = z.object({
  id: z.string(),
  studentId: z.string(),
  studentName: z.string(),
  schoolYearId: z.string(),
  kind: z.enum(TEXTBOOK_AID_KINDS),
  amountCents: z.number(),
  source: z.string(),
  receivedOn: z.string(),
  reference: z.string().nullable(),
  cancellation: CancellationSchema,
});

/** What a student has on loan, asked for and received: for the family and the student. */
export const StudentTextbookLoansSchema = z.object({
  loans: z.array(TextbookLoanSchema),
  requests: z.array(TextbookLoanRequestSchema),
  aids: z.array(TextbookAidSchema),
});

export type CreateTextbookCopy = z.infer<typeof CreateTextbookCopySchema>;
export type TextbookCopy = z.infer<typeof TextbookCopySchema>;
export type CreateTextbookLoanRequest = z.infer<typeof CreateTextbookLoanRequestSchema>;
export type DecideTextbookLoanRequest = z.infer<typeof DecideTextbookLoanRequestSchema>;
export type TextbookLoanRequest = z.infer<typeof TextbookLoanRequestSchema>;
export type CreateTextbookLoan = z.infer<typeof CreateTextbookLoanSchema>;
export type ReturnTextbookLoan = z.infer<typeof ReturnTextbookLoanSchema>;
export type TextbookLoan = z.infer<typeof TextbookLoanSchema>;
export type CreateTextbookAid = z.infer<typeof CreateTextbookAidSchema>;
export type TextbookAid = z.infer<typeof TextbookAidSchema>;
export type StudentTextbookLoans = z.infer<typeof StudentTextbookLoansSchema>;
