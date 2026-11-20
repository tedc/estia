import { normalizeTaxCode } from './tax-code';

/**
 * Messe a disposizione (MAD, PERS-10): who is in no graduatoria offers to work at the school by a
 * public form. The person confirms the e-mail, the school protocols the offer and keeps it for a
 * time it decides; when a graduatoria is exhausted, the office looks for offers by classe di
 * concorso or ATA profile and convokes them. Every choice below is the school's (`MadPolicy`).
 */

/** How the office reads the offers of a post: in the order they arrived, or by surname. */
export const MAD_ORDERS = ['received', 'family_name'] as const;
export type MadOrder = (typeof MAD_ORDERS)[number];

/**
 * Where an offer stands: waiting for the e-mail confirmation, lapsed without it, valid, replaced
 * by a later one of the same person, past its keeping time, erased, annulled by the office.
 */
export const MAD_STATES = [
  'unconfirmed',
  'lapsed',
  'active',
  'superseded',
  'expired',
  'erased',
  'cancelled',
] as const;
export type MadState = (typeof MAD_STATES)[number];

export const MAD_ANSWERS = ['accepted', 'refused'] as const;
export type MadAnswer = (typeof MAD_ANSWERS)[number];

/**
 * The e-mails of an offer: the link to confirm, the protocol receipt, a convocation, and the
 * notice to the address of an earlier offer that another address used the same codice fiscale.
 */
export const MAD_MAIL_KINDS = [
  'confirmation',
  'receipt',
  'convocation',
  'tax_code_reused',
] as const;
export type MadMailKind = (typeof MAD_MAIL_KINDS)[number];

export const MAD_CONVOCATION_STATES = [
  'pending',
  'expired',
  'accepted',
  'refused',
  'withdrawn',
] as const;
export type MadConvocationState = (typeof MAD_CONVOCATION_STATES)[number];

/** The register's suggested privacy notice: the school writes its own (with its DPO). */
export const DEFAULT_MAD_PRIVACY_NOTICE = [
  'I dati di questo modulo sono trattati dalla scuola, titolare del trattamento, solo per valutare',
  'la messa a disposizione e per un eventuale contratto di supplenza (art. 6, par. 1, lett. b) ed e)',
  'del Regolamento UE 2016/679). Li leggono la dirigenza e la segreteria del personale; non sono',
  'comunicati ad altri se non per obbligo di legge. Sono conservati per il periodo indicato in',
  'questa pagina, poi cancellati; resta solo la registrazione di protocollo. Si possono chiedere',
  'accesso, rettifica e cancellazione alla scuola e al suo responsabile della protezione dei dati,',
  'e proporre reclamo al Garante per la protezione dei dati personali.',
].join(' ');

/** The register's suggested declaration: the school writes its own. */
export const DEFAULT_MAD_DECLARATION =
  'Dichiaro, ai sensi del D.P.R. 445/2000, di non essere inserito in graduatorie di istituto o provinciali per le supplenze per gli insegnamenti o i profili indicati e di aver presentato messa a disposizione in una sola provincia.';

/** What the school decides about the offers it receives. */
export interface MadPolicy {
  /** Whether the public form takes offers; closed until the school opens it. */
  open: boolean;
  /** Months an offer is kept after its confirmation, then erased (to be set with the DPO). */
  retentionMonths: number;
  /** Hours the person has to confirm the e-mail; an offer not confirmed is erased. */
  confirmHours: number;
  /** Hours a convoked person has to answer. */
  responseHours: number;
  curriculumRequired: boolean;
  phoneRequired: boolean;
  birthDateRequired: boolean;
  order: MadOrder;
  privacyNotice: string;
  declaration: string;
  /** Code of the titolario class the offers are protocolled in. */
  protocolClassCode: string;
  /** Who the automatic protocol entries are registered for; null = the principal in office. */
  registrarId: string | null;
}

export const DEFAULT_MAD_POLICY: MadPolicy = {
  open: false,
  retentionMonths: 12,
  confirmHours: 48,
  responseHours: 24,
  curriculumRequired: true,
  phoneRequired: false,
  birthDateRequired: true,
  order: 'received',
  privacyNotice: DEFAULT_MAD_PRIVACY_NOTICE,
  declaration: DEFAULT_MAD_DECLARATION,
  protocolClassCode: 'VII.1',
  registrarId: null,
};

const POST = /^[A-Z0-9][A-Z0-9-]{0,19}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ]{6,20}$/;

/**
 * A classe di concorso or profile as written: «a12» and «A 12» are «A-12»; «adss», «cs» are
 * «ADSS», «CS». The same reading as the graduatorie (PERS-9), so an offer is found by the code
 * of the exhausted ranking. Null when it is not a code.
 */
export function normalizeMadPost(value: string): string | null {
  let code = value.trim().toUpperCase().replace(/\s+/g, '-');
  const m = /^([A-Z])-?(\d{1,3})$/.exec(code);
  if (m) code = `${m[1]}-${(m[2] as string).padStart(2, '0')}`;
  return POST.test(code) ? code : null;
}

export interface MadDraft {
  familyName: string;
  givenName: string;
  taxCode: string;
  birthDate?: string | null | undefined;
  email: string;
  phone?: string | null | undefined;
  posts: readonly string[];
  qualifications: string;
  declarationAccepted: boolean;
  privacyAccepted: boolean;
  /** A field hidden to people: a robot fills it. */
  honeypot?: string | undefined;
}

export type MadDraftProblem =
  | 'mad_closed'
  | 'looks_automated'
  | 'name_missing'
  | 'tax_code_invalid'
  | 'email_invalid'
  | 'phone_required'
  | 'phone_invalid'
  | 'birth_date_required'
  | 'posts_missing'
  | 'post_invalid'
  | 'qualifications_missing'
  | 'declaration_required'
  | 'privacy_required';

export type MadDraftCheck =
  | {
      ok: true;
      value: {
        familyName: string;
        givenName: string;
        taxCode: string;
        email: string;
        phone: string | null;
        birthDate: string | null;
        posts: string[];
      };
    }
  | { ok: false; reason: MadDraftProblem };

/** An offer as the public form sends it, checked against the school's choices. */
export function checkMadDraft(draft: MadDraft, policy: MadPolicy): MadDraftCheck {
  const fail = (reason: MadDraftProblem): MadDraftCheck => ({ ok: false, reason });
  if (!policy.open) return fail('mad_closed');
  if (draft.honeypot && draft.honeypot.trim() !== '') return fail('looks_automated');
  const familyName = draft.familyName.trim();
  const givenName = draft.givenName.trim();
  if (!familyName || !givenName) return fail('name_missing');
  const taxCode = normalizeTaxCode(draft.taxCode);
  if (!taxCode) return fail('tax_code_invalid');
  const email = draft.email.trim().toLowerCase();
  if (!EMAIL.test(email)) return fail('email_invalid');
  const phone = draft.phone?.trim() ? draft.phone.trim() : null;
  if (policy.phoneRequired && !phone) return fail('phone_required');
  if (phone && !PHONE.test(phone)) return fail('phone_invalid');
  const birthDate = draft.birthDate ?? null;
  if (policy.birthDateRequired && !birthDate) return fail('birth_date_required');
  if (draft.posts.length === 0) return fail('posts_missing');
  const posts: string[] = [];
  for (const p of draft.posts) {
    const code = normalizeMadPost(p);
    if (!code) return fail('post_invalid');
    if (!posts.includes(code)) posts.push(code);
  }
  if (draft.qualifications.trim().length < 3) return fail('qualifications_missing');
  if (!draft.declarationAccepted) return fail('declaration_required');
  if (!draft.privacyAccepted) return fail('privacy_required');
  return { ok: true, value: { familyName, givenName, taxCode, email, phone, birthDate, posts } };
}

/** The last day an offer confirmed on `confirmedOn` is kept: so many months on, at month end. */
export function madRetainUntil(confirmedOn: string, months: number): string {
  const [y, m, d] = confirmedOn.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0));
  const day = Math.min(d, last.getUTCDate());
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), day))
    .toISOString()
    .slice(0, 10);
}

export interface MadFacts {
  confirmedAt: Date | null;
  confirmBy: Date;
  retainUntil: string | null;
  supersededAt: Date | null;
  erasedAt: Date | null;
  cancelledAt: Date | null;
}

/** Where an offer stands at `now` (`today` is the date in Italy). */
export function madState(f: MadFacts, now: Date, today: string): MadState {
  if (f.erasedAt) return 'erased';
  if (f.cancelledAt) return 'cancelled';
  if (!f.confirmedAt) return now > f.confirmBy ? 'lapsed' : 'unconfirmed';
  if (f.supersededAt) return 'superseded';
  if (f.retainUntil !== null && f.retainUntil < today) return 'expired';
  return 'active';
}

/**
 * Whether the personal data of an offer are due to be erased: not confirmed in time, or past
 * the keeping time, or replaced and annulled ones once their keeping time is over too. The
 * protocol entry stays.
 */
export function madDueForErasure(f: MadFacts, now: Date, today: string): boolean {
  if (f.erasedAt) return false;
  if (!f.confirmedAt) return now > f.confirmBy;
  return f.retainUntil !== null && f.retainUntil < today;
}

/** Offers in the school's order: by arrival (protocol), or by surname and name. */
export function orderMad<
  T extends { confirmedAt: Date | null; createdAt: Date; familyName: string; givenName: string },
>(rows: readonly T[], order: MadOrder): T[] {
  const at = (r: T) => (r.confirmedAt ?? r.createdAt).getTime();
  return [...rows].sort((a, b) =>
    order === 'family_name'
      ? a.familyName.localeCompare(b.familyName, 'it') ||
        a.givenName.localeCompare(b.givenName, 'it') ||
        at(a) - at(b)
      : at(a) - at(b),
  );
}

/** The deadline of a convocation made at `from`. */
export function madResponseDeadline(from: Date, hours: number): Date {
  return new Date(from.getTime() + hours * 3_600_000);
}

export interface MadConvocationFacts {
  answer: MadAnswer | null;
  respondBy: Date;
  cancelledAt: Date | null;
}

export function madConvocationState(c: MadConvocationFacts, now: Date): MadConvocationState {
  if (c.answer) return c.answer;
  if (c.cancelledAt) return 'withdrawn';
  return now > c.respondBy ? 'expired' : 'pending';
}

export type MadAnswerProblem = 'already_answered' | 'convocation_withdrawn';

/** An answer is written once; after the deadline it is still recorded (the office decides). */
export function checkMadAnswer(
  c: MadConvocationFacts,
): { ok: true } | { ok: false; reason: MadAnswerProblem } {
  if (c.answer) return { ok: false, reason: 'already_answered' };
  if (c.cancelledAt) return { ok: false, reason: 'convocation_withdrawn' };
  return { ok: true };
}

/** The subject of the protocol entry: what is offered, never more of the person than the name. */
export function madProtocolSubject(posts: readonly string[]): string {
  return `Messa a disposizione per ${posts.join(', ')}`;
}

/** The school's choices about offers, checked beyond their shape. */
export function checkMadPolicy(
  p: Pick<MadPolicy, 'retentionMonths' | 'confirmHours' | 'responseHours' | 'protocolClassCode'>,
): { ok: true } | { ok: false; reason: 'retention_out_of_range' | 'hours_out_of_range' } {
  if (!Number.isInteger(p.retentionMonths) || p.retentionMonths < 1 || p.retentionMonths > 120)
    return { ok: false, reason: 'retention_out_of_range' };
  for (const h of [p.confirmHours, p.responseHours])
    if (!Number.isInteger(h) || h < 1 || h > 720)
      return { ok: false, reason: 'hours_out_of_range' };
  return { ok: true };
}

/**
 * How much the public form takes in a day (Italian day), the school's choice (SEC-12): offers
 * submitted, kilobytes of curricula uploaded, automatic protocol entries, and the size of one
 * curriculum (never above the register's `ATTACHMENT_MAX_BYTES`). Beyond a cap the form answers
 * with a stable error and the office is told once that day.
 */
export interface MadLimits {
  dailySubmissions: number;
  dailyUploadKb: number;
  dailyProtocolEntries: number;
  curriculumMaxKb: number;
}

export const DEFAULT_MAD_LIMITS: MadLimits = {
  dailySubmissions: 100,
  dailyUploadKb: 200 * 1024,
  dailyProtocolEntries: 100,
  curriculumMaxKb: 5 * 1024,
};

/** The ranges a school may choose in. */
export const MAD_LIMIT_RANGES: Record<keyof MadLimits, readonly [number, number]> = {
  dailySubmissions: [1, 10_000],
  dailyUploadKb: [16, 10_000_000],
  dailyProtocolEntries: [1, 10_000],
  curriculumMaxKb: [16, 51_200],
};

export function checkMadLimits(
  l: MadLimits,
): { ok: true } | { ok: false; reason: 'limit_out_of_range'; field: keyof MadLimits } {
  for (const field of Object.keys(MAD_LIMIT_RANGES) as (keyof MadLimits)[]) {
    const [min, max] = MAD_LIMIT_RANGES[field];
    const v = l[field];
    if (!Number.isInteger(v) || v < min || v > max)
      return { ok: false, reason: 'limit_out_of_range', field };
  }
  return { ok: true };
}

/** What the public form did today in a school, as `audit_log` counts it. */
export interface MadDayUsage {
  submissions: number;
  uploadBytes: number;
  protocolEntries: number;
}

export type MadLimitKind = 'submissions' | 'upload_bytes' | 'protocol_entries';

/**
 * Whether one more step of the public form goes beyond the school's daily cap: a submission, an
 * upload of `bytes`, a confirmation (an automatic protocol entry). Null when it fits.
 */
export function madLimitHit(
  usage: MadDayUsage,
  limits: MadLimits,
  step: { kind: 'submission' } | { kind: 'upload'; bytes: number } | { kind: 'confirmation' },
): MadLimitKind | null {
  if (step.kind === 'submission')
    return usage.submissions + 1 > limits.dailySubmissions ? 'submissions' : null;
  if (step.kind === 'upload')
    return usage.uploadBytes + step.bytes > limits.dailyUploadKb * 1024 ? 'upload_bytes' : null;
  return usage.protocolEntries + 1 > limits.dailyProtocolEntries ? 'protocol_entries' : null;
}

/** The size of one curriculum: the school's, within the register's cap for every file. */
export function madCurriculumMaxBytes(limits: MadLimits, registerMaxBytes: number): number {
  return Math.min(limits.curriculumMaxKb * 1024, registerMaxBytes);
}
