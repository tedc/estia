import { toCsv } from './csv';
import type { ProtocolDirection, Role } from './vocabulary';

/**
 * The protocol register (registro di protocollo informatico, DPR 445/2000, artt. 53-57): each
 * document received or sent gets the next number of the calendar year, gapless, with date and
 * time, correspondent, subject, classification by the titolario and the SHA-256 fingerprint of
 * the document. Nothing changes after registration; an entry is only annulled, keeping its number.
 */

/** A class of the titolario (piano di classificazione): a hierarchical code and its title. */
export interface TitolarioClass {
  code: string;
  title: string;
}

/**
 * A default titolario, after the classification plan for the istituzioni scolastiche (titles in
 * roman numerals, classes numbered within them). To be checked against the plan the school has
 * adopted: the school loads it and adds, or retires, its own classes.
 */
export const DEFAULT_TITOLARIO: readonly TitolarioClass[] = [
  { code: 'I', title: 'Amministrazione' },
  { code: 'I.1', title: 'Normativa e disposizioni attuative' },
  { code: 'I.2', title: 'Organigramma e funzionigramma' },
  { code: 'I.3', title: 'Audit, statistica e sicurezza di dati e informazioni' },
  { code: 'I.4', title: 'Archivio, accesso, privacy, trasparenza e relazioni con il pubblico' },
  { code: 'I.5', title: 'Registri e repertori di carattere generale' },
  { code: 'I.6', title: 'Progetti e iniziative istituzionali' },
  { code: 'II', title: 'Organi e organismi' },
  { code: 'II.1', title: 'Consiglio di istituto' },
  { code: 'II.2', title: 'Consiglio di classe' },
  { code: 'II.3', title: 'Collegio dei docenti' },
  { code: 'II.4', title: 'Giunta esecutiva' },
  { code: 'II.5', title: 'Dirigente scolastico' },
  { code: 'II.6', title: 'Direttore dei servizi generali e amministrativi' },
  { code: 'II.7', title: 'Comitato di valutazione dei docenti' },
  { code: 'II.8', title: 'Comitati dei genitori e degli studenti, rapporti scuola-famiglia' },
  { code: 'II.9', title: 'Reti scolastiche' },
  { code: 'II.10', title: 'Rapporti sindacali, contrattazione e RSU' },
  { code: 'II.11', title: 'Commissioni e gruppi di lavoro' },
  { code: 'III', title: 'Attività giuridico-legale' },
  { code: 'III.1', title: 'Contenzioso' },
  { code: 'III.2', title: 'Violazioni amministrative e reati' },
  { code: 'III.3', title: 'Responsabilità civile, penale e amministrativa' },
  { code: 'III.4', title: 'Pareri e consulenze' },
  { code: 'IV', title: 'Didattica' },
  { code: 'IV.1', title: 'Piano triennale dell’offerta formativa' },
  { code: 'IV.2', title: 'Attività extracurricolari' },
  { code: 'IV.3', title: 'Registro di classe, dei docenti e dei profili' },
  { code: 'IV.4', title: 'Libri di testo' },
  { code: 'IV.5', title: 'Progetti e materiali didattici' },
  { code: 'IV.6', title: 'Viaggi di istruzione, scambi, stage e tirocini' },
  { code: 'IV.7', title: 'Biblioteca, emeroteca, videoteca e sussidi' },
  { code: 'IV.8', title: 'Salute e prevenzione' },
  { code: 'IV.9', title: 'Attività sportive' },
  { code: 'IV.10', title: 'Elaborati e prospetti degli scrutini' },
  { code: 'IV.11', title: 'Esami di Stato e di idoneità' },
  { code: 'V', title: 'Studenti e diplomati' },
  { code: 'V.1', title: 'Orientamento' },
  { code: 'V.2', title: 'Ammissioni e iscrizioni' },
  { code: 'V.3', title: 'Anagrafe degli studenti e formazione delle classi' },
  { code: 'V.4', title: 'Cursus studiorum' },
  { code: 'V.5', title: 'Procedimenti disciplinari' },
  { code: 'V.6', title: 'Diritto allo studio e servizi agli alunni' },
  { code: 'V.7', title: 'Tutela della salute e farmaci' },
  { code: 'V.8', title: 'Esoneri' },
  { code: 'V.9', title: 'Attività parascolastiche' },
  { code: 'V.10', title: 'Disabilità, disturbi specifici e bisogni educativi speciali' },
  { code: 'VI', title: 'Finanza e patrimonio' },
  { code: 'VI.1', title: 'Entrate e finanziamenti' },
  { code: 'VI.2', title: 'Uscite e piano dei pagamenti' },
  { code: 'VI.3', title: 'Bilancio, tesoreria, cassa e verifiche contabili' },
  { code: 'VI.4', title: 'Imposte, tasse, contributi previdenziali e assistenziali' },
  { code: 'VI.5', title: 'Assicurazioni' },
  { code: 'VI.6', title: 'Utilizzo di beni di terzi, comodato' },
  { code: 'VI.7', title: 'Inventario e rendiconto patrimoniale' },
  { code: 'VI.8', title: 'Infrastrutture e logistica' },
  { code: 'VI.9', title: 'Sicurezza e documento di valutazione dei rischi' },
  { code: 'VI.10', title: 'Beni mobili e servizi' },
  { code: 'VI.11', title: 'Sistemi informatici, telematici e fonia' },
  { code: 'VII', title: 'Personale' },
  { code: 'VII.1', title: 'Organici, graduatorie e reclutamento' },
  { code: 'VII.2', title: 'Carriera' },
  { code: 'VII.3', title: 'Trattamento giuridico ed economico' },
  { code: 'VII.4', title: 'Assenze' },
  { code: 'VII.5', title: 'Formazione, aggiornamento e sviluppo professionale' },
  { code: 'VII.6', title: 'Incarichi, valutazione e disciplina' },
  { code: 'VII.7', title: 'Sorveglianza sanitaria' },
  { code: 'VII.8', title: 'Collaboratori esterni' },
  { code: 'VIII', title: 'Oggetti diversi' },
];

const CODE = /^[IVXLC]+(\.[1-9]\d{0,2}){0,3}$/;

/** A titolario code: a title in roman numerals, then up to three numbered levels («I.3.2»). */
export function isTitolarioCode(code: string): boolean {
  return CODE.test(code);
}

/** The code one level up («I.3» → «I»), or `null` for a title. */
export function parentTitolarioCode(code: string): string | null {
  const at = code.lastIndexOf('.');
  return at < 0 ? null : code.slice(0, at);
}

/** The numbering is renewed every calendar year (DPR 445/2000, art. 57): the year of a date. */
export function protocolYearOf(date: string): number {
  return Number(date.slice(0, 4));
}

/** The number as written on the document: at least seven digits and the year («0000012/2026»). */
export function protocolSignature(number: number, year: number): string {
  return `${String(number).padStart(7, '0')}/${year}`;
}

// ── Emergency register (DPR 445/2000, art. 63) ────────────────────────────────

/**
 * How the emergency register numbers its entries: `year` = one sequence for every emergency
 * register of the calendar year (art. 63, c. 3: the numbering identifies each document even
 * across successive interruptions); `register` = each register starts again from 1, and its
 * signature carries the number of the register.
 */
export const EMERGENCY_NUMBERINGS = ['year', 'register'] as const;
export type EmergencyNumbering = (typeof EMERGENCY_NUMBERINGS)[number];

/** Who may authorise (open and close) an emergency register: the responsible of the service. */
export const EMERGENCY_OPENER_ROLES = ['principal', 'dsga'] as const satisfies readonly Role[];
export type EmergencyOpenerRole = (typeof EMERGENCY_OPENER_ROLES)[number];

/**
 * The school's choices on the emergency register: the prefix of its numbers, how it numbers,
 * who authorises it. Each register keeps the prefix and numbering it was opened with.
 */
export interface EmergencyRegisterRules {
  prefix: string;
  numbering: EmergencyNumbering;
  openers: readonly EmergencyOpenerRole[];
}

/** Until the school chooses: «E», one sequence per year, authorised by the principal. */
export const DEFAULT_EMERGENCY_RULES: EmergencyRegisterRules = {
  prefix: 'E',
  numbering: 'year',
  openers: ['principal'],
};

const EMERGENCY_PREFIX = /^[A-Z][A-Z0-9]{0,5}$/;

/** A prefix of the emergency numbers: a capital letter, then up to five letters or digits. */
export function isEmergencyPrefix(prefix: string): boolean {
  return EMERGENCY_PREFIX.test(prefix);
}

/**
 * The number of an emergency entry as written on the document: the prefix and seven digits
 * («E0000003/2026»); with one sequence per register, the register comes first («E2-0000003/2026»).
 * Never equal to an ordinary signature, which starts with a digit.
 */
export function emergencySignature(input: {
  prefix: string;
  numbering: EmergencyNumbering;
  registerNumber: number;
  number: number;
  year: number;
}): string {
  const register = input.numbering === 'register' ? `${input.registerNumber}-` : '';
  return `${input.prefix}${register}${String(input.number).padStart(7, '0')}/${input.year}`;
}

export type EmergencyTimeProblem = 'in_future' | 'before_start' | 'after_end' | null;

/**
 * Whether a moment fits an emergency register: not in the future, not before the interruption
 * began, not after it ended (when it has). Used for the entries and for the end itself.
 */
export function emergencyTimeProblem(
  at: Date,
  register: { startedAt: Date; endedAt: Date | null },
  now: Date,
): EmergencyTimeProblem {
  if (at.getTime() > now.getTime()) return 'in_future';
  if (at.getTime() < register.startedAt.getTime()) return 'before_start';
  if (register.endedAt && at.getTime() > register.endedAt.getTime()) return 'after_end';
  return null;
}

const DIRECTION_LABELS: Record<ProtocolDirection, string> = {
  incoming: 'Entrata',
  outgoing: 'Uscita',
  internal: 'Interno',
};

export interface DailyRegisterEntry {
  number: number;
  year: number;
  registeredAt: Date;
  direction: ProtocolDirection;
  correspondent: string;
  subject: string;
  classificationCode: string;
  senderReference: string | null;
  senderDate: string | null;
  documentSha256: string | null;
  cancelledAt: Date | null;
  cancellationReason: string | null;
  cancellationAuthorization: string | null;
}

const TIMESTAMP = new Intl.DateTimeFormat('it-IT', {
  timeZone: 'Europe/Rome',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

/**
 * The daily register (registro giornaliero di protocollo) as CSV: every entry of the day by
 * number, annulled ones included and marked, so that the numbers run without holes.
 */
export function dailyRegisterCsv(entries: readonly DailyRegisterEntry[]): string {
  const header = [
    'Numero',
    'Data e ora',
    'Verso',
    'Mittente o destinatario',
    'Oggetto',
    'Classificazione',
    'Protocollo del mittente',
    'Data del mittente',
    'Impronta SHA-256',
    'Annullato il',
    'Motivo dell’annullamento',
    'Autorizzazione',
  ];
  const rows = [...entries]
    .sort((a, b) => a.number - b.number)
    .map((e) => [
      protocolSignature(e.number, e.year),
      TIMESTAMP.format(e.registeredAt),
      DIRECTION_LABELS[e.direction],
      e.correspondent,
      e.subject,
      e.classificationCode,
      e.senderReference,
      e.senderDate,
      e.documentSha256,
      e.cancelledAt ? TIMESTAMP.format(e.cancelledAt) : null,
      e.cancellationReason,
      e.cancellationAuthorization,
    ]);
  return toCsv([header, ...rows]);
}

/**
 * The titolario class of the signed circulars, registered in the protocol when the principal
 * signs: «I.1 Normativa e disposizioni attuative» of the default titolario («Da verificare»).
 */
export const CIRCULAR_CLASS_CODE = 'I.1';

/** What the segnatura of a protocol entry carries (Linee guida AgID 2021, allegato 6). */
export interface SegnaturaInput {
  /** Codice IPA of the administration, e.g. «istsc_fiis01200x». */
  ipaCode: string;
  /** Code of the area organizzativa omogenea (AOO), as registered on IPA. */
  aooCode: string;
  /** Code of the protocol register of the AOO. */
  registerCode: string;
  number: number;
  /** Date of registration, YYYY-MM-DD. */
  registeredOn: string;
  direction: ProtocolDirection;
  subject: string;
  classificationCode: string;
  /** SHA-256 of the main document, hex, if there is one. */
  documentSha256: string | null;
}

export type SegnaturaResult =
  | { ok: true; text: string; xml: string }
  | { ok: false; reason: 'invalid_ipa_code' | 'invalid_aoo_code' | 'invalid_register_code' };

const DIRECTION_CODES: Record<ProtocolDirection, string> = {
  incoming: 'E',
  outgoing: 'U',
  internal: 'I',
};

const xmlText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The codes of the school that identify its protocol (PROT-7): the codice IPA of the
 * administration, the code of its AOO and of the protocol register, each as registered on
 * IndicePA. A school chooses and writes them; the register suggests none.
 */
export interface SegnaturaCodes {
  ipaCode: string;
  aooCode: string;
  registerCode: string;
}

export type SegnaturaCodesCheck =
  | { ok: true; codes: SegnaturaCodes }
  | { ok: false; reason: 'invalid_ipa_code' | 'invalid_aoo_code' | 'invalid_register_code' };

/**
 * Checks the codes as codes (letters, digits, underscore) and writes them as the segnatura does:
 * the IPA code in lower case, AOO and register in upper case, without spaces around.
 */
export function checkSegnaturaCodes(codes: SegnaturaCodes): SegnaturaCodesCheck {
  const ipaCode = codes.ipaCode.trim();
  const aooCode = codes.aooCode.trim();
  const registerCode = codes.registerCode.trim();
  if (!/^[a-z0-9_]{2,40}$/i.test(ipaCode)) return { ok: false, reason: 'invalid_ipa_code' };
  if (!/^[A-Z0-9_]{1,40}$/i.test(aooCode)) return { ok: false, reason: 'invalid_aoo_code' };
  if (!/^[A-Z0-9_]{1,40}$/i.test(registerCode))
    return { ok: false, reason: 'invalid_register_code' };
  return {
    ok: true,
    codes: {
      ipaCode: ipaCode.toLowerCase(),
      aooCode: aooCode.toUpperCase(),
      registerCode: registerCode.toUpperCase(),
    },
  };
}

/**
 * The segnatura di protocollo: the identifying data written on (or attached to) a registered
 * document — administration (codice IPA), AOO, register, number of seven digits, date — and the
 * metadata of the allegato 6 of the Linee guida AgID (subject, classification, hash of the
 * document). `text` is the stamp printed on the document, `xml` the Segnatura.xml sent with it.
 * The XML follows the structure of the allegato in a reduced form: to be checked against the
 * official schema before interoperating with another AOO.
 */
export function protocolSegnatura(input: SegnaturaInput): SegnaturaResult {
  const codes = checkSegnaturaCodes(input);
  if (!codes.ok) return codes;
  const { ipaCode, aooCode, registerCode } = codes.codes;
  const number = String(input.number).padStart(7, '0');
  const [y, m, d] = input.registeredOn.split('-');
  const text = [
    ipaCode,
    aooCode,
    registerCode,
    number,
    `${d}/${m}/${y}`,
    DIRECTION_CODES[input.direction],
  ].join(' - ');
  const hash = input.documentSha256
    ? `\n    <Documento>\n      <Impronta algoritmo="SHA-256" codifica="hex">${xmlText(input.documentSha256)}</Impronta>\n    </Documento>`
    : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Segnatura xmlns="http://www.agid.gov.it/protocollo/" versione="2021-05">
  <Intestazione>
    <Identificatore>
      <CodiceAmministrazione>${xmlText(ipaCode)}</CodiceAmministrazione>
      <CodiceAOO>${xmlText(aooCode)}</CodiceAOO>
      <CodiceRegistro>${xmlText(registerCode)}</CodiceRegistro>
      <NumeroRegistrazione>${number}</NumeroRegistrazione>
      <DataRegistrazione>${xmlText(input.registeredOn)}</DataRegistrazione>
    </Identificatore>
    <Verso>${DIRECTION_CODES[input.direction]}</Verso>
    <Oggetto>${xmlText(input.subject)}</Oggetto>
    <Classifica>${xmlText(input.classificationCode)}</Classifica>
  </Intestazione>
  <Descrizione>${hash}
  </Descrizione>
</Segnatura>
`;
  return { ok: true, text, xml };
}
