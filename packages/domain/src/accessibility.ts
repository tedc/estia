/**
 * Accessibility obligations of a school as a public administration (Legge 4/2004, Linee guida
 * AgID; A11Y-16): every page links the school's accessibility statement, published on
 * form.agid.gov.it, and anyone may report a barrier, which the school answers within 30 days.
 */

/** Days the school has to answer a report (Linee guida AgID, § 4.2): the law's, not a choice. */
export const ACCESSIBILITY_RESPONSE_DAYS = 30;

/**
 * The procedure at AgID for who gets no answer, or an unsatisfying one, within the 30 days: the
 * Difensore civico per il digitale (art. 17, comma 1-quater, CAD).
 */
export const AGID_PROCEDURE_URL = 'https://difensore.agid.gov.it/';

/** Where AgID publishes the statements of the administrations. */
export const AGID_STATEMENT_HOST = 'form.agid.gov.it';

/** The longest report the register keeps: enough for a page of words. */
export const ACCESSIBILITY_REPORT_MAX = 4000;

export type StatementUrlCheck =
  | { ok: true; url: string }
  | { ok: false; reason: 'not_a_url' | 'not_agid' };

/**
 * The address of the school's statement: an https page on form.agid.gov.it, where AgID keeps the
 * statements (the school writes it there with its SPID and copies the link here).
 */
export function checkStatementUrl(raw: string): StatementUrlCheck {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, reason: 'not_a_url' };
  }
  if (url.protocol !== 'https:' || url.hostname !== AGID_STATEMENT_HOST || url.username)
    return { ok: false, reason: 'not_agid' };
  return { ok: true, url: url.toString() };
}

/** An e-mail address as far as the register checks one: something@domain.tld, no spaces. */
export function isContactEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim()) && raw.trim().length <= 200;
}

/** The last day of the 30 to answer a report received at `receivedAt`. */
export function accessibilityAnswerDue(receivedAt: Date): Date {
  return new Date(receivedAt.getTime() + ACCESSIBILITY_RESPONSE_DAYS * 86_400_000);
}

/**
 * Whole days that remain to answer: 30 on the day of the report, 0 once the time is up, negative
 * when it has passed (the presidenza sees how late it is).
 */
export function accessibilityDaysLeft(receivedAt: Date, now: Date): number {
  const left = (accessibilityAnswerDue(receivedAt).getTime() - now.getTime()) / 86_400_000;
  return left >= 0 ? Math.ceil(left) : Math.floor(left);
}

export type AccessibilityReportCheck =
  | { ok: true; value: { body: string; contactEmail: string | null; page: string | null } }
  | { ok: false; reason: 'looks_automated' | 'body_missing' | 'body_too_long' | 'email_invalid' };

/**
 * A report as the public form sends it. A hidden field filled in means a robot; the contact is
 * optional (an anonymous report still counts), and checked when given; the page is the address
 * where the barrier was found, kept as a path of the register.
 */
export function checkAccessibilityReport(input: {
  body: string;
  contactEmail?: string | null;
  page?: string | null;
  honeypot?: string | null;
}): AccessibilityReportCheck {
  if (input.honeypot?.trim()) return { ok: false, reason: 'looks_automated' };
  const body = input.body.trim();
  if (!body) return { ok: false, reason: 'body_missing' };
  if (body.length > ACCESSIBILITY_REPORT_MAX) return { ok: false, reason: 'body_too_long' };
  const email = input.contactEmail?.trim() ? input.contactEmail.trim() : null;
  if (email && !isContactEmail(email)) return { ok: false, reason: 'email_invalid' };
  const page = input.page?.trim() ? input.page.trim().slice(0, 300) : null;
  return { ok: true, value: { body, contactEmail: email, page } };
}
