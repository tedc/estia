import { z } from 'zod';
import { DateSchema } from './common';

// Accessibility obligations of the school (A11Y-16, Legge 4/2004 and Linee guida AgID): the
// statement on form.agid.gov.it, the contact for reports, the reports and their answers.

/**
 * The school's statement and the address that receives the reports: null until the presidenza
 * sets them (the register then shows a notice to the presidenza).
 */
export const AccessibilitySettingsSchema = z.object({
  statementUrl: z.string().trim().max(500).nullable(),
  contactEmail: z.string().trim().max(200).nullable(),
});
export type AccessibilitySettings = z.infer<typeof AccessibilitySettingsSchema>;

/** What every page links (public pages, sign-in, the frame of the register). */
export const AccessibilityLinksSchema = z.object({
  school: z.object({ name: z.string(), ministryCode: z.string() }),
  statementUrl: z.string().nullable(),
  contactEmail: z.string().nullable(),
  /** Days the school has to answer a report: 30, by law. */
  responseDays: z.number().int(),
  /** The procedure at AgID (Difensore civico per il digitale) for an answer missing or wrong. */
  agidProcedureUrl: z.string(),
});
export type AccessibilityLinks = z.infer<typeof AccessibilityLinksSchema>;

/** A report from the public form. `website` is hidden to people: it must stay empty. */
export const SubmitAccessibilityReportSchema = z.object({
  body: z.string().max(4000),
  contactEmail: z.string().max(200).nullish(),
  page: z.string().max(300).nullish(),
  website: z.string().max(200).nullish(),
});
export type SubmitAccessibilityReport = z.infer<typeof SubmitAccessibilityReportSchema>;

export const SubmittedAccessibilityReportSchema = z.object({
  id: z.string(),
  /** The last day the school has to answer (ISO instant). */
  answerBy: z.string(),
});
export type SubmittedAccessibilityReport = z.infer<typeof SubmittedAccessibilityReportSchema>;

/** A report as the presidenza sees it: open ones first, with the days left of the 30. */
export const AccessibilityReportSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  body: z.string(),
  contactEmail: z.string().nullable(),
  page: z.string().nullable(),
  answer: z.string().nullable(),
  answeredAt: z.string().nullable(),
  answeredBy: z.string().nullable(),
  answerBy: z.string(),
  /**
   * How it came: `register` (the form), `email`, `paper`, `phone` (recorded by the presidenza).
   * A plain string: clients show a value they do not know as it is.
   */
  receivedVia: z.string(),
  /** When it came (the day, for one recorded afterwards): the 30 days run from it. */
  receivedAt: z.string(),
  /** Who recorded it, for one that came outside the register. */
  recordedBy: z.string().nullable(),
  /** Whole days left to answer; 0 or less once the time is up. Null when answered. */
  daysLeft: z.number().int().nullable(),
});
export type AccessibilityReport = z.infer<typeof AccessibilityReportSchema>;
export const AccessibilityReportListSchema = z.array(AccessibilityReportSchema);

export const AnswerAccessibilityReportSchema = z.object({
  answer: z.string().trim().min(1).max(4000),
});
export type AnswerAccessibilityReport = z.infer<typeof AnswerAccessibilityReportSchema>;

/** The ways a report arrives outside the register, recorded afterwards by the presidenza. */
export const RECORDED_REPORT_CHANNELS = ['email', 'paper', 'phone'] as const;

/**
 * A report that reached the school by email, letter or phone, recorded by the presidenza (the
 * hybrid rule): the 30 days run from `receivedOn`, the day it came.
 */
export const RecordAccessibilityReportSchema = z.object({
  body: z.string().max(4000),
  contactEmail: z.string().max(200).nullish(),
  page: z.string().max(300).nullish(),
  receivedVia: z.enum(RECORDED_REPORT_CHANNELS),
  receivedOn: DateSchema,
});
export type RecordAccessibilityReport = z.infer<typeof RecordAccessibilityReportSchema>;
