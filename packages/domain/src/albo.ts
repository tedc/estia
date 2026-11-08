import { addDays } from './calendar';
import type { PublicNoticeKind, PublicNoticeStatus } from './vocabulary';

/**
 * The albo online (L. 69/2009, art. 32) and Amministrazione trasparente (D.Lgs. 33/2013). An act
 * published on the albo has a number of the calendar year, gapless, and a period of publication;
 * when the period ends it is in the historical archive, which follows from the dates alone. An
 * act is never changed: only annulled, and the annulment stays visible on the albo.
 */

/**
 * Days an act stays on the albo by kind before the school sets its own (the regulation of its
 * albo, `schools.albo_publication_days`): fifteen consecutive days is the usual rule for the acts
 * of local and school administrations (to be verified kind by kind: calls and rankings may follow
 * their own rules). Only the starting value: see `publicationDaysByKind`.
 */
export const DEFAULT_PUBLICATION_DAYS: Readonly<Record<PublicNoticeKind, number>> = {
  decree: 15,
  deliberation: 15,
  call: 15,
  ranking: 15,
  award: 15,
  other: 15,
};

/** The longest period accepted, in days: a year. */
export const MAX_PUBLICATION_DAYS = 366;

/**
 * The school's days by kind: what it chose, and the starting value for a kind it never set or
 * for a stored value no longer acceptable. Kinds the register does not know are dropped.
 */
export function publicationDaysByKind(
  chosen: Readonly<Record<string, unknown>>,
): Record<PublicNoticeKind, number> {
  const days = { ...DEFAULT_PUBLICATION_DAYS };
  for (const kind of Object.keys(days) as PublicNoticeKind[]) {
    const value = chosen[kind];
    if (
      typeof value === 'number' &&
      Number.isInteger(value) &&
      value >= 1 &&
      value <= MAX_PUBLICATION_DAYS
    )
      days[kind] = value;
  }
  return days;
}

/**
 * How many days an act is published: the days the publisher asked for, otherwise the school's
 * days for its kind (`publicationDaysByKind`).
 */
export function publicationDays(
  kind: PublicNoticeKind,
  schoolDays: Readonly<Record<PublicNoticeKind, number>>,
  requested?: number,
): number {
  return requested ?? schoolDays[kind] ?? DEFAULT_PUBLICATION_DAYS[kind];
}

/** The period of publication: `days` consecutive days from `from`, both ends included. */
export function publicationPeriod(from: string, days: number): { from: string; until: string } {
  return { from, until: addDays(from, days - 1) };
}

/** Where an act stands today: from its dates, without any job moving it. */
export function publicNoticeStatus(
  notice: { publishedFrom: string; publishedUntil: string; cancelled: boolean },
  today: string,
): PublicNoticeStatus {
  if (notice.cancelled) return 'cancelled';
  if (today < notice.publishedFrom) return 'scheduled';
  if (today <= notice.publishedUntil) return 'published';
  return 'archived';
}

/**
 * Until when a content of Amministrazione trasparente stays published: five years from 1 January
 * of the year after the publication (D.Lgs. 33/2013, art. 8, c. 3). Then it leaves the public
 * pages and stays in the school's archive. Longer terms set by other rules (acts still in force)
 * are to be handled when they come up.
 */
export function transparencyExpiresOn(publishedOn: string): string {
  return `${Number(publishedOn.slice(0, 4)) + 6}-01-01`;
}

/** Whether a content of Amministrazione trasparente is still on the public pages `today`. */
export function transparencyIsPublic(publishedOn: string, today: string): boolean {
  return today < transparencyExpiresOn(publishedOn);
}

/** The number on the albo as written on the act: «12/2026». */
export function publicNoticeSignature(number: number, year: number): string {
  return `${number}/${year}`;
}

/** A section of Amministrazione trasparente: a path of slugs («bilanci/bilancio-preventivo»). */
export interface TransparencySection {
  slug: string;
  title: string;
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*){0,2}$/;

/** A section path: up to three levels of lowercase slugs. */
export function isTransparencySlug(slug: string): boolean {
  return SLUG.test(slug);
}

/** The section one level up, or `null` for a first-level section. */
export function parentTransparencySlug(slug: string): string | null {
  const at = slug.lastIndexOf('/');
  return at < 0 ? null : slug.slice(0, at);
}

/**
 * The sections of Amministrazione trasparente for a school, after the annex of D.Lgs. 33/2013
 * as ANAC applied it to the istituzioni scolastiche: the first-level sections that apply to a
 * school and the most used second-level ones. Parents come before their sections. To be
 * verified against the annex in force; the school adds or retires its own.
 */
export const DEFAULT_TRANSPARENCY_SECTIONS: readonly TransparencySection[] = [
  { slug: 'disposizioni-generali', title: 'Disposizioni generali' },
  {
    slug: 'disposizioni-generali/piano-prevenzione-corruzione',
    title: 'Piano triennale per la prevenzione della corruzione e della trasparenza',
  },
  { slug: 'disposizioni-generali/atti-generali', title: 'Atti generali' },
  { slug: 'organizzazione', title: 'Organizzazione' },
  { slug: 'organizzazione/articolazione-uffici', title: 'Articolazione degli uffici' },
  { slug: 'organizzazione/telefono-posta-elettronica', title: 'Telefono e posta elettronica' },
  { slug: 'consulenti-collaboratori', title: 'Consulenti e collaboratori' },
  { slug: 'personale', title: 'Personale' },
  { slug: 'personale/dotazione-organica', title: 'Dotazione organica' },
  { slug: 'personale/tassi-assenza', title: 'Tassi di assenza' },
  { slug: 'personale/contrattazione-collettiva', title: 'Contrattazione collettiva' },
  { slug: 'personale/contrattazione-integrativa', title: 'Contrattazione integrativa' },
  { slug: 'bandi-concorso', title: 'Bandi di concorso' },
  { slug: 'performance', title: 'Performance' },
  { slug: 'attivita-procedimenti', title: 'Attività e procedimenti' },
  { slug: 'attivita-procedimenti/tipologie-procedimento', title: 'Tipologie di procedimento' },
  { slug: 'provvedimenti', title: 'Provvedimenti' },
  { slug: 'provvedimenti/provvedimenti-dirigenti', title: 'Provvedimenti dei dirigenti' },
  { slug: 'bandi-gara-contratti', title: 'Bandi di gara e contratti' },
  { slug: 'sovvenzioni', title: 'Sovvenzioni, contributi, sussidi, vantaggi economici' },
  { slug: 'bilanci', title: 'Bilanci' },
  { slug: 'bilanci/bilancio-preventivo-consuntivo', title: 'Bilancio preventivo e consuntivo' },
  { slug: 'beni-immobili', title: 'Beni immobili e gestione patrimonio' },
  { slug: 'controlli-rilievi', title: 'Controlli e rilievi sull’amministrazione' },
  { slug: 'servizi-erogati', title: 'Servizi erogati' },
  { slug: 'pagamenti', title: 'Pagamenti dell’amministrazione' },
  {
    slug: 'pagamenti/indicatore-tempestivita',
    title: 'Indicatore di tempestività dei pagamenti',
  },
  { slug: 'pagamenti/iban-pagamenti-informatici', title: 'IBAN e pagamenti informatici' },
  { slug: 'altri-contenuti', title: 'Altri contenuti' },
  { slug: 'altri-contenuti/prevenzione-corruzione', title: 'Prevenzione della corruzione' },
  { slug: 'altri-contenuti/accesso-civico', title: 'Accesso civico' },
];

export type PublicationReportResult =
  | { ok: true; days: number; statement: string }
  | { ok: false; reason: 'publication_not_ended' | 'notice_cancelled' };

const italianDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/**
 * The referto di avvenuta pubblicazione: the statement that an act stayed on the albo online for
 * its whole period, with dates and the hash of the document. Only once the period has ended and
 * for an act not annulled.
 */
export function publicationReport(
  notice: {
    signature: string;
    subject: string;
    publishedFrom: string;
    publishedUntil: string;
    cancelled: boolean;
    documentSha256: string | null;
  },
  schoolName: string,
  today: string,
): PublicationReportResult {
  if (notice.cancelled) return { ok: false, reason: 'notice_cancelled' };
  if (today <= notice.publishedUntil) return { ok: false, reason: 'publication_not_ended' };
  const days =
    Math.round(
      (Date.parse(notice.publishedUntil) - Date.parse(notice.publishedFrom)) / 86_400_000,
    ) + 1;
  const hash = notice.documentSha256
    ? ` Impronta SHA-256 del documento pubblicato: ${notice.documentSha256}.`
    : '';
  return {
    ok: true,
    days,
    statement:
      `Si attesta che l’atto n. ${notice.signature} «${notice.subject}» è stato pubblicato ` +
      `all’albo online di ${schoolName} dal ${italianDate(notice.publishedFrom)} al ` +
      `${italianDate(notice.publishedUntil)}, per ${days} giorni consecutivi.${hash}`,
  };
}
