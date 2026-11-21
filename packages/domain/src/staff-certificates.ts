import { addDays } from './calendar';
import { checkPlaceholders, fillText, textValue } from './document-sources';
import { DEFAULT_TITOLARIO } from './protocol';
import type { StaffCertificateForm, StaffCertificateKind } from './vocabulary';

/**
 * Certificates of service and declarations of the personnel (PERS-11). The office of the
 * personnel issues them from the personal file (PERS-8): each one is registered in the outgoing
 * protocol, reserved to the person, filed in the fascicolo personale and sent to the person. How
 * they are issued is the school's choice (`StaffCertificatePolicy`): as a digital act, kept by the
 * register with its fingerprint, or on paper, printed and signed by hand.
 */

/** A model of declaration of the school: a title and a text with placeholders. */
export interface DeclarationTemplate {
  /** A short key, stable: `a-z`, digits and `_`. */
  key: string;
  title: string;
  body: string;
}

/** Who signs the certificates of the school. */
export const STAFF_CERTIFICATE_SIGNERS = ['principal', 'dsga'] as const;
export type StaffCertificateSigner = (typeof STAFF_CERTIFICATE_SIGNERS)[number];

/**
 * The school's choices on certificates and declarations: none of them is fixed by the register.
 */
export interface StaffCertificatePolicy {
  /** The form a certificate takes when the office does not pick another one. */
  defaultForm: StaffCertificateForm;
  /** Whether the office may issue one in the other form (a paper copy asked by the person). */
  otherFormAllowed: boolean;
  /** Who signs: the principal, or the DSGA. */
  signer: StaffCertificateSigner;
  /**
   * The words printed in place of the handwritten signature on a digital certificate (empty: none).
   * The register does not sign: a school that signs digitally with its own tool says it here.
   */
  digitalSignatureNote: string;
  /** Whether the service certificate prints the weekly hours and the part time. */
  includeHours: boolean;
  /** The class of the titolario certificates and their requests are filed in. */
  classCode: string;
  /** The school's models of declarations, in the order the office sees them. */
  templates: readonly DeclarationTemplate[];
}

/** The placeholders a model of declaration may use. */
export const DECLARATION_PLACEHOLDERS = [
  'name',
  'qualification',
  'employment',
  'competitionClass',
  'serviceStart',
  'weeklyHours',
  'school',
  'date',
] as const;
export type DeclarationPlaceholder = (typeof DECLARATION_PLACEHOLDERS)[number];

/**
 * The wording of art. 40, c. 02, DPR 445/2000 (as amended by L. 183/2011, art. 15): a certificate
 * of a public administration carries it, or it is void. It is the law, not a choice of the school.
 */
export const PRIVATE_USE_NOTICE =
  'Il presente certificato non può essere prodotto agli organi della pubblica amministrazione o ai privati gestori di pubblici servizi.';

/** The register's starting point: a digital act signed by the principal, two models. */
export const DEFAULT_STAFF_CERTIFICATE_POLICY: StaffCertificatePolicy = {
  defaultForm: 'digital',
  otherFormAllowed: true,
  signer: 'principal',
  digitalSignatureNote:
    'Firma autografa sostituita a mezzo stampa ai sensi dell’art. 3, comma 2, del D.Lgs. 39/1993.',
  includeHours: true,
  classCode: 'VII.2',
  templates: [
    {
      key: 'servizio_in_corso',
      title: 'Dichiarazione di servizio in corso',
      body: 'Si dichiara che {name} presta servizio presso {school} in qualità di {qualification}, con rapporto {employment}, dal {serviceStart}.',
    },
    {
      key: 'libera',
      title: 'Dichiarazione',
      body: 'Si dichiara che {name}, in servizio presso {school} in qualità di {qualification},',
    },
  ],
};

/** The codes of the catalog (DOC-2) the placeholders of a declaration stand for. */
export const DECLARATION_SOURCES: Record<DeclarationPlaceholder, string> = {
  name: 'person.name',
  qualification: 'person.qualification',
  employment: 'person.employment',
  competitionClass: 'person.competition_class',
  serviceStart: 'person.service_start',
  weeklyHours: 'person.weekly_hours',
  school: 'school.name',
  date: 'school.date',
};

const TEMPLATE_KEY = /^[a-z0-9_]{2,40}$/;

export type DeclarationTextCheck =
  | { ok: true }
  | { ok: false; reason: 'unknown_placeholder'; placeholder: string };

/** A text only with known placeholders: a typo would stay in the declaration. */
export function checkDeclarationText(text: string): DeclarationTextCheck {
  const check = checkPlaceholders(text, DECLARATION_PLACEHOLDERS);
  return check.ok
    ? check
    : { ok: false, reason: 'unknown_placeholder', placeholder: check.placeholder };
}

export type StaffCertificatePolicyRefusal =
  | 'template_key_invalid'
  | 'template_key_repeated'
  | 'unknown_placeholder'
  | 'unknown_protocol_class';

export type StaffCertificatePolicyCheck =
  | { ok: true }
  | { ok: false; reason: StaffCertificatePolicyRefusal; detail?: string };

/** Models with distinct keys and known placeholders, a class of the default titolario. */
export function checkStaffCertificatePolicy(
  policy: StaffCertificatePolicy,
): StaffCertificatePolicyCheck {
  if (!DEFAULT_TITOLARIO.some((c) => c.code === policy.classCode))
    return { ok: false, reason: 'unknown_protocol_class', detail: policy.classCode };
  const keys = new Set<string>();
  for (const t of policy.templates) {
    if (!TEMPLATE_KEY.test(t.key))
      return { ok: false, reason: 'template_key_invalid', detail: t.key };
    if (keys.has(t.key)) return { ok: false, reason: 'template_key_repeated', detail: t.key };
    keys.add(t.key);
    const text = checkDeclarationText(t.body);
    if (!text.ok) return { ok: false, reason: 'unknown_placeholder', detail: text.placeholder };
  }
  return { ok: true };
}

/**
 * The form of a certificate: the school's default, or the other one when the office asks for it
 * and the school allows it.
 */
export function staffCertificateForm(
  policy: Pick<StaffCertificatePolicy, 'defaultForm' | 'otherFormAllowed'>,
  requested?: StaffCertificateForm | null,
): { ok: true; form: StaffCertificateForm } | { ok: false; reason: 'form_not_allowed' } {
  if (!requested || requested === policy.defaultForm) return { ok: true, form: policy.defaultForm };
  return policy.otherFormAllowed
    ? { ok: true, form: requested }
    : { ok: false, reason: 'form_not_allowed' };
}

/** A row of the legal position (staff_contracts) as it matters for a certificate. */
export interface ServiceRow {
  validFrom: string;
  serviceEndOn: string | null;
  qualification: string | null;
  employmentKind: string | null;
  competitionClass: string | null;
  weeklyMinutes: number | null;
  partTimePercent: number;
  cancelled: boolean;
  /** When it was recorded: of two rows from the same day, the later one counts. */
  recordedAt: string;
}

/** A period of service in the school, with what the certificate prints of it. */
export interface ServicePeriod {
  from: string;
  /** Null: still in service. */
  to: string | null;
  qualification: string | null;
  employmentKind: string | null;
  competitionClass: string | null;
  weeklyMinutes: number | null;
  partTimePercent: number;
}

const sameTerms = (a: ServicePeriod, b: ServicePeriod) =>
  a.qualification === b.qualification &&
  a.employmentKind === b.employmentKind &&
  a.competitionClass === b.competitionClass &&
  a.weeklyMinutes === b.weeklyMinutes &&
  a.partTimePercent === b.partTimePercent;

/**
 * The periods of service in the school up to `today`, from the history of the legal position: each
 * row holds from its date to the day before the next one, or to its end of service. Cancelled
 * rows and rows from a future date do not count; two periods in a row with the same terms (a row
 * recorded for a change of plesso) are one.
 */
export function servicePeriods(rows: readonly ServiceRow[], today: string): ServicePeriod[] {
  const byDay = new Map<string, ServiceRow>();
  for (const r of rows) {
    if (r.cancelled || r.validFrom > today) continue;
    const earlier = byDay.get(r.validFrom);
    if (!earlier || earlier.recordedAt <= r.recordedAt) byDay.set(r.validFrom, r);
  }
  const ordered = [...byDay.values()].sort((a, b) => a.validFrom.localeCompare(b.validFrom));
  const periods: ServicePeriod[] = [];
  ordered.forEach((r, i) => {
    const next = ordered[i + 1];
    const beforeNext = next ? addDays(next.validFrom, -1) : null;
    let to = r.serviceEndOn;
    if (beforeNext && (to === null || to > beforeNext)) to = beforeNext;
    if (to !== null && to < r.validFrom) return;
    const period: ServicePeriod = {
      from: r.validFrom,
      to,
      qualification: r.qualification,
      employmentKind: r.employmentKind,
      competitionClass: r.competitionClass,
      weeklyMinutes: r.weeklyMinutes,
      partTimePercent: r.partTimePercent,
    };
    const last = periods[periods.length - 1];
    if (last && last.to !== null && addDays(last.to, 1) === period.from && sameTerms(last, period))
      last.to = period.to;
    else periods.push(period);
  });
  return periods;
}

/** The values a declaration is filled with; an unknown value is left as a blank line. */
export type DeclarationValues = Record<DeclarationPlaceholder, string | null>;

/**
 * The text of a declaration from the office's text with placeholders: filled in one pass, so a
 * value with braces stays as it is; a value the register does not hold becomes «____».
 */
export function fillDeclaration(text: string, values: DeclarationValues): string {
  const byCode = Object.fromEntries(
    DECLARATION_PLACEHOLDERS.map((p) => [DECLARATION_SOURCES[p], textValue(values[p])]),
  );
  return fillText(text, byCode, { aliases: DECLARATION_SOURCES, missing: '____' });
}

/**
 * The subject of the outgoing protocol entry: the kind of document, never its content (a
 * declaration may be about health or family). The entry is reserved to the person.
 */
export function staffCertificateSubject(kind: StaffCertificateKind, title: string): string {
  return kind === 'service' ? 'Certificato di servizio' : `Dichiarazione: ${title}`;
}

/** The weekly hours as a certificate prints them, «18 ore» or «18 ore e 30 minuti». */
export function weeklyHoursText(minutes: number | null): string | null {
  if (minutes === null) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours} ore${rest ? ` e ${rest} minuti` : ''}`;
}

/** The certificate a request of the desk asked for is issued once, for the applicant, while it waits. */
export type CertificateRequestRefusal =
  | 'not_a_certificate_request'
  | 'other_person'
  | 'request_withdrawn'
  | 'already_issued';

export function certificateRequestProblem(
  request: { kind: string; applicantId: string; status: string; cancelled: boolean },
  userId: string,
): CertificateRequestRefusal | null {
  if (request.kind !== 'certificate') return 'not_a_certificate_request';
  if (request.applicantId !== userId) return 'other_person';
  if (request.cancelled) return 'request_withdrawn';
  if (request.status !== 'pending') return 'already_issued';
  return null;
}
