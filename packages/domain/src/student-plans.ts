import { addDays } from './calendar';
import {
  ADULT_PLAN_SIGNERS,
  type AdultPlanSigners,
  type BodyKind,
  type PlanApprovalStage,
  type PlanDeadlineStatus,
  type PlanMeasureKind,
  type PlanSignatureRole,
  STUDENT_PLAN_KINDS,
  type StudentPlanKind,
} from './vocabulary';

/**
 * PEI, PDP and PFI: versioned documents of one student. Only the section structure is
 * fixed here (keys and titles); the content is written by the school. Section keys are public
 * API: add, never rename.
 */
export interface PlanSection {
  key: string;
  title: string;
}

/**
 * PEI: the sections of the national model for secondary school (D.I. 182/2020, as updated by
 * D.I. 153/2023), at the level of their titles.
 */
const PEI_SECTIONS: readonly PlanSection[] = [
  { key: 'composizione_glo', title: 'Composizione del GLO' },
  { key: 'quadro_informativo', title: '1. Quadro informativo' },
  {
    key: 'profilo_funzionamento',
    title: '2. Elementi generali desunti dal Profilo di Funzionamento',
  },
  { key: 'progetto_individuale', title: '3. Raccordo con il Progetto Individuale' },
  {
    key: 'osservazioni_studente',
    title: '4. Osservazioni sullo studente per progettare gli interventi di sostegno didattico',
  },
  {
    key: 'interventi_studente',
    title:
      '5. Interventi per lo studente: obiettivi educativi e didattici, strumenti, strategie e modalità',
  },
  { key: 'osservazioni_contesto', title: '6. Osservazioni sul contesto: barriere e facilitatori' },
  {
    key: 'interventi_contesto',
    title: '7. Interventi sul contesto per realizzare un ambiente di apprendimento inclusivo',
  },
  { key: 'percorso_curricolare', title: '8. Interventi sul percorso curricolare' },
  {
    key: 'organizzazione_inclusione',
    title: '9. Organizzazione generale del progetto di inclusione e utilizzo delle risorse',
  },
  { key: 'certificazione_competenze', title: '10. Certificazione delle competenze' },
  {
    key: 'verifica_finale',
    title: '11. Verifica finale e proposte per le risorse professionali e i servizi di supporto',
  },
  { key: 'pei_provvisorio', title: '12. PEI redatto in via provvisoria per l’anno successivo' },
];

/**
 * PDP: there is no single national model; these are the parts the Linee guida for DSA
 * (DM 12 luglio 2011) and L. 170/2010, art. 5 ask for.
 */
const PDP_SECTIONS: readonly PlanSection[] = [
  { key: 'dati_generali', title: 'Dati generali' },
  { key: 'funzionamento', title: 'Descrizione del funzionamento delle abilità strumentali' },
  { key: 'caratteristiche_apprendimento', title: 'Caratteristiche del processo di apprendimento' },
  { key: 'strategie_didattiche', title: 'Strategie e metodologie didattiche' },
  { key: 'strumenti_compensativi', title: 'Strumenti compensativi' },
  { key: 'misure_dispensative', title: 'Misure dispensative' },
  { key: 'verifica_valutazione', title: 'Criteri e modalità di verifica e valutazione' },
  { key: 'patto_famiglia', title: 'Patto con la famiglia' },
];

/**
 * PFI of the vocational courses (D.Lgs. 61/2017, art. 5, c. 1, lett. a; DM 92/2018, art. 3): no
 * national model; the parts the decree names, at the level of their titles (to be verified).
 */
const PFI_SECTIONS: readonly PlanSection[] = [
  { key: 'dati_generali', title: 'Dati generali e docente tutor' },
  {
    key: 'bilancio_iniziale',
    title:
      'Bilancio personale iniziale: saperi e competenze acquisiti, anche in contesti non formali e informali',
  },
  { key: 'obiettivi', title: 'Obiettivi formativi e risultati di apprendimento attesi' },
  {
    key: 'azioni',
    title: 'Azioni di personalizzazione del percorso: quote orarie, recupero, potenziamento, PCTO',
  },
  { key: 'revisioni', title: 'Revisioni periodiche e verifica dei risultati' },
  { key: 'orientamento', title: 'Orientamento, riorientamento e passaggi tra percorsi' },
];

/**
 * PFP of a high-level student-athlete (DM 279/2018 and the yearly note of the Ministry): no
 * national text beyond the model of the programme; the parts it names, at the level of their
 * titles (to be verified with the note of the year). The measures (absences for competitions and
 * training, scheduled tests, distance learning) are sections, written by the class council.
 */
const PFP_SECTIONS: readonly PlanSection[] = [
  { key: 'dati_generali', title: 'Dati generali: disciplina, livello e requisiti sportivi' },
  { key: 'tutor', title: 'Tutor scolastico e tutor sportivo esterno' },
  {
    key: 'impegni_sportivi',
    title: 'Impegni sportivi: calendario di gare, allenamenti e ritiri',
  },
  { key: 'frequenza_assenze', title: 'Frequenza e assenze per gare e allenamenti' },
  { key: 'verifiche_programmate', title: 'Verifiche e interrogazioni programmate' },
  { key: 'didattica_distanza', title: 'Didattica a distanza e materiali di studio' },
  { key: 'valutazione', title: 'Criteri di verifica, valutazione e recupero' },
  {
    key: 'patto_formativo',
    title: 'Impegni di scuola, famiglia, studente e tutor sportivo',
  },
];

export const PLAN_SECTIONS: Record<StudentPlanKind, readonly PlanSection[]> = {
  pei: PEI_SECTIONS,
  pdp: PDP_SECTIONS,
  pfi: PFI_SECTIONS,
  pfp: PFP_SECTIONS,
};

/**
 * Which body approves a plan: the GLO the PEI (D.I. 182/2020, art. 3), the class council the PDP,
 * the PFI (DM 92/2018, art. 3) and the PFP of a student-athlete (DM 279/2018).
 */
export const PLAN_APPROVING_BODY: Record<StudentPlanKind, BodyKind> = {
  pei: 'glo',
  pdp: 'class_council',
  pfi: 'class_council',
  pfp: 'class_council',
};

/** Plans with no health data, shared with the student: the PFI and the PFP. */
export function sharedWithStudent(kind: StudentPlanKind | undefined): boolean {
  return kind === 'pfi' || kind === 'pfp';
}

export type PlanSections = Record<string, { text: string }>;

export type PlanSectionsCheck =
  | { ok: true }
  | { ok: false; reason: 'unknown_section'; key: string };

/** Only sections of the model; any of them may be empty or missing in a draft. */
export function checkPlanSections(
  kind: StudentPlanKind,
  sections: PlanSections,
): PlanSectionsCheck {
  const known = new Set(PLAN_SECTIONS[kind].map((s) => s.key));
  for (const key of Object.keys(sections)) {
    if (!known.has(key)) return { ok: false, reason: 'unknown_section', key };
  }
  return { ok: true };
}

/** A new version never overwrites: it is the next number after the existing ones. */
export function nextPlanVersion(existing: readonly number[]): number {
  return existing.reduce((max, v) => Math.max(max, v), 0) + 1;
}

export type PlanAccess = 'write' | 'read' | 'none';

type PlanRelation = 'admin' | 'teacher' | 'guardian' | 'self' | 'none';

/**
 * Who sees a plan: the administration and the teachers of the student's class council write new
 * versions; the student's guardians read; nobody else. The student reads their own PFI, which is
 * shared with them (DM 92/2018, art. 3), and their PFP; a PEI or a PDP only once of age, when they
 * sign it themselves (PLAN-5).
 */
export function planAccess(
  relation: PlanRelation,
  kind?: StudentPlanKind,
  studentIsAdult = false,
): PlanAccess {
  if (relation === 'admin' || relation === 'teacher') return 'write';
  if (relation === 'guardian') return 'read';
  if (relation === 'self' && (sharedWithStudent(kind) || studentIsAdult)) return 'read';
  return 'none';
}

/** The school's choice on who signs the plans of a student of age (PLAN-5). */
export interface PlanSignaturePolicy {
  adultSigners: AdultPlanSigners;
}

/**
 * The starting value keeps what the register did before PLAN-5 (the guardians may sign) and adds
 * the student of age: who signs for an adult is to be verified (docs/decisions.md).
 */
export const DEFAULT_PLAN_SIGNATURE_POLICY: PlanSignaturePolicy = {
  adultSigners: 'student_and_guardians',
};

/** A value the register no longer knows reads as the starting one. */
export function adultPlanSignersOf(stored: string): AdultPlanSigners {
  return (ADULT_PLAN_SIGNERS as readonly string[]).includes(stored)
    ? (stored as AdultPlanSigners)
    : DEFAULT_PLAN_SIGNATURE_POLICY.adultSigners;
}

/**
 * On whose behalf this person signs an approved plan, or `null` if they may not: a guardian for a
 * minor (and for a student of age when the school lets the guardians sign too); the student for
 * their own PFI or PFP and, once of age, for every plan of theirs.
 */
export function planSignerRole(
  relation: PlanRelation,
  kind: StudentPlanKind,
  studentIsAdult: boolean,
  policy: PlanSignaturePolicy = DEFAULT_PLAN_SIGNATURE_POLICY,
): PlanSignatureRole | null {
  if (relation === 'self') return sharedWithStudent(kind) || studentIsAdult ? 'self' : null;
  if (relation === 'guardian')
    return !studentIsAdult || policy.adultSigners === 'student_and_guardians' ? 'guardian' : null;
  return null;
}

/**
 * A structured measure of a plan: what the teacher applies, for one subject or for all. Written
 * by the class council with the plan; the compact list teachers see comes from these, never from
 * parsing the free text of the sections.
 */
export interface PlanMeasure {
  kind: PlanMeasureKind;
  text: string;
  /** `null`: every subject. */
  subjectId: string | null;
}

export const MAX_PLAN_MEASURES = 60;

export type PlanMeasuresCheck =
  | { ok: true }
  | { ok: false; reason: 'too_many_measures' | 'empty_measure' | 'duplicate_measure' };

/** Not too many, none empty, no repeats of the same measure for the same subject. */
export function checkPlanMeasures(measures: readonly PlanMeasure[]): PlanMeasuresCheck {
  if (measures.length > MAX_PLAN_MEASURES) return { ok: false, reason: 'too_many_measures' };
  const seen = new Set<string>();
  for (const m of measures) {
    const text = m.text.trim();
    if (!text) return { ok: false, reason: 'empty_measure' };
    const key = `${m.kind}|${m.subjectId ?? '*'}|${text.toLowerCase()}`;
    if (seen.has(key)) return { ok: false, reason: 'duplicate_measure' };
    seen.add(key);
  }
  return { ok: true };
}

/** A version of a plan, enough to pick the one in force. */
export interface PlanVersionRef {
  id: string;
  kind: StudentPlanKind;
  version: number;
  /** Start of its school year (YYYY-MM-DD): a later year wins over a higher version. */
  yearStartsOn: string;
  measures: readonly PlanMeasure[];
  /** Approved (by the GLO or the class council) and not annulled. */
  approved: boolean;
}

const laterThan = (a: PlanVersionRef, b: PlanVersionRef) =>
  a.yearStartsOn > b.yearStartsOn || (a.yearStartsOn === b.yearStartsOn && a.version > b.version);

/**
 * The plans in force for a student: for each kind, the latest approved version (latest school
 * year first). A kind with no approved version at all keeps the latest version, as before
 * approvals were recorded (21/10/2026), marked not approved. Their measures, for one subject when
 * asked (that subject's and the general ones).
 */
export function measuresInForce(
  versions: readonly PlanVersionRef[],
  subjectId?: string,
): { plans: PlanVersionRef[]; measures: (PlanMeasure & { planKind: StudentPlanKind })[] } {
  const latest = new Map<StudentPlanKind, PlanVersionRef>();
  for (const v of versions) {
    const current = latest.get(v.kind);
    if (
      !current ||
      (v.approved && !current.approved) ||
      (v.approved === current.approved && laterThan(v, current))
    )
      latest.set(v.kind, v);
  }
  const plans = [...latest.values()].sort((a, b) => a.kind.localeCompare(b.kind));
  const measures = plans.flatMap((p) =>
    p.measures
      .filter((m) => subjectId === undefined || m.subjectId === null || m.subjectId === subjectId)
      .map((m) => ({ ...m, planKind: p.kind })),
  );
  return { plans, measures };
}

/**
 * The legal deadlines of the plans as month and day (MM-DD) in the school year; each school may
 * set its own (`schools.*_due_on`, null = these). PEI by 31 October, interim review, final review
 * by 30 June (D.I. 182/2020, art. 15-16); PDP within the first trimester (Linee guida DSA, DM 12
 * luglio 2011, § 3.1); PFI by 31 January of the first year, reviewed at the end of each year
 * (DM 92/2018, art. 3). To be verified: `docs/decisions.md`.
 */
export const DEFAULT_PLAN_DEADLINES = {
  peiInitial: '10-31',
  peiInterim: '03-31',
  peiFinal: '06-30',
  pdpInitial: '11-30',
  pfiInitial: '01-31',
  pfiFinal: '06-30',
} as const;
export type PlanDeadlines = Record<keyof typeof DEFAULT_PLAN_DEADLINES, string>;

/** A school's deadlines: its own where set, the defaults elsewhere. */
export function planDeadlines(
  own: Partial<Record<keyof PlanDeadlines, string | null>>,
): PlanDeadlines {
  const result = { ...DEFAULT_PLAN_DEADLINES } as PlanDeadlines;
  for (const key of Object.keys(result) as (keyof PlanDeadlines)[]) {
    const value = own[key];
    if (value) result[key] = value;
  }
  return result;
}

/** MM-DD that exists in every year (no 29 February). */
export function isMonthDay(value: string): boolean {
  const m = /^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.exec(value);
  if (!m) return false;
  const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][Number(m[1]) - 1] ?? 0;
  return Number(m[2]) <= days;
}

/** The first date with this month and day on or after the start of the school year. */
export function dueDateInYear(yearStartsOn: string, monthDay: string): string {
  const year = Number(yearStartsOn.slice(0, 4));
  const candidate = `${year}-${monthDay}`;
  return candidate >= yearStartsOn ? candidate : `${year + 1}-${monthDay}`;
}

/** A deadline of one plan of one student in a school year. */
export interface PlanMilestone {
  kind: StudentPlanKind;
  stage: PlanApprovalStage;
  dueOn: string;
}

/**
 * What a student owes in a school year: a PEI (approval, interim and final review) when they
 * have one or a GLO; a PDP (approval) when they have one; in a vocational course the PFI,
 * approved in the first year and reviewed at the end of every year.
 */
export function planMilestones(input: {
  yearStartsOn: string;
  deadlines: PlanDeadlines;
  pei: boolean;
  pdp: boolean;
  /** Level (1–5) of the class in a vocational course, or null. */
  vocationalLevel: number | null;
}): PlanMilestone[] {
  const at = (md: string) => dueDateInYear(input.yearStartsOn, md);
  const d = input.deadlines;
  const result: PlanMilestone[] = [];
  if (input.pei)
    result.push(
      { kind: 'pei', stage: 'initial', dueOn: at(d.peiInitial) },
      { kind: 'pei', stage: 'interim_review', dueOn: at(d.peiInterim) },
      { kind: 'pei', stage: 'final_review', dueOn: at(d.peiFinal) },
    );
  if (input.pdp) result.push({ kind: 'pdp', stage: 'initial', dueOn: at(d.pdpInitial) });
  if (input.vocationalLevel === 1)
    result.push({ kind: 'pfi', stage: 'initial', dueOn: at(d.pfiInitial) });
  if (input.vocationalLevel !== null)
    result.push({ kind: 'pfi', stage: 'final_review', dueOn: at(d.pfiFinal) });
  return result.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

/** Met on time, met late, open, or missed (today past the due date, nothing approved). */
export function milestoneStatus(
  dueOn: string,
  doneOn: string | null,
  today: string,
): PlanDeadlineStatus {
  if (doneOn) return doneOn <= dueOn ? 'done' : 'done_late';
  return today > dueOn ? 'overdue' : 'pending';
}

/**
 * Who hears of a deadline coming (PLAN-6): the inclusion referent (PEI and PDP only: the PFI is
 * not theirs), the coordinator of the student's class, the PFI tutor (PFI only), the principal.
 * The school chooses among them (`schools.plan_reminder_to`). Add at the end, never rename.
 */
export const PLAN_REMINDER_RECIPIENTS = [
  'inclusion_referent',
  'coordinator',
  'pfi_tutor',
  'principal',
] as const;
export type PlanReminderRecipient = (typeof PLAN_REMINDER_RECIPIENTS)[number];

/**
 * The register's proposal: a reminder two weeks before the deadline, to the referent and the
 * coordinator. Each school sets its own days (null = no reminders) and recipients.
 */
export const DEFAULT_PLAN_REMINDER_DAYS = 14;
export const DEFAULT_PLAN_REMINDER_TO: readonly PlanReminderRecipient[] = [
  'inclusion_referent',
  'coordinator',
];

/**
 * Whether a deadline is to be recalled today: nothing approved yet, not passed, and at most
 * `reminderDays` days ahead (0 = on the day only). Never when the school chose no reminders (null).
 */
export function reminderDue(
  dueOn: string,
  doneOn: string | null,
  today: string,
  reminderDays: number | null,
): boolean {
  if (reminderDays === null || doneOn) return false;
  return today <= dueOn && addDays(dueOn, -reminderDays) <= today;
}

/** The recipients the school chose who concern a kind of plan, in the school's order. */
export function reminderRecipientsFor(
  kind: StudentPlanKind,
  chosen: readonly PlanReminderRecipient[],
): PlanReminderRecipient[] {
  return chosen.filter((r) =>
    r === 'inclusion_referent'
      ? kind === 'pei' || kind === 'pdp'
      : r === 'pfi_tutor'
        ? kind === 'pfi'
        : true,
  );
}

/**
 * Measures often written in a PDP or a PEI (L. 170/2010 and the Linee guida DSA of 2011), proposed
 * when writing so that the same measure has the same words in every plan. The code is stable
 * (public API): codes are added, never renamed. The school can always write its own text.
 */
export const COMMON_PLAN_MEASURES = [
  { code: 'calculator', kind: 'compensatory', text: 'Uso della calcolatrice' },
  {
    code: 'formula_tables',
    kind: 'compensatory',
    text: 'Tabelle, formulari e mappe durante le verifiche',
  },
  { code: 'text_to_speech', kind: 'compensatory', text: 'Sintesi vocale e audiolibri' },
  {
    code: 'word_processor',
    kind: 'compensatory',
    text: 'Videoscrittura con correttore ortografico',
  },
  { code: 'concept_maps', kind: 'compensatory', text: 'Mappe concettuali e schemi' },
  { code: 'digital_dictionary', kind: 'compensatory', text: 'Dizionario digitale' },
  { code: 'no_reading_aloud', kind: 'dispensatory', text: 'Dispensa dalla lettura ad alta voce' },
  {
    code: 'no_dictation',
    kind: 'dispensatory',
    text: 'Dispensa dalla scrittura sotto dettatura e dal prendere appunti',
  },
  {
    code: 'extra_time',
    kind: 'dispensatory',
    text: 'Tempi più lunghi per le verifiche scritte (fino al 30% in più)',
  },
  {
    code: 'fewer_items',
    kind: 'dispensatory',
    text: 'Verifiche con meno esercizi, a parità di obiettivi',
  },
  {
    code: 'scheduled_orals',
    kind: 'dispensatory',
    text: 'Interrogazioni programmate e compensazione orale delle prove scritte',
  },
  {
    code: 'content_over_form',
    kind: 'dispensatory',
    text: 'Valutazione del contenuto più che della forma',
  },
  {
    code: 'oral_foreign_language',
    kind: 'dispensatory',
    text: 'Nelle lingue straniere prove orali al posto di quelle scritte, quando possibile',
  },
] as const satisfies readonly { code: string; kind: PlanMeasureKind; text: string }[];

export const COMMON_PLAN_MEASURE_CODES = COMMON_PLAN_MEASURES.map((m) => m.code);
export type CommonPlanMeasureCode = (typeof COMMON_PLAN_MEASURES)[number]['code'];

/**
 * Who is told that an approved version waits for their signature (PLAN-4): the school chooses
 * the kinds of plan, because some sign on paper at the meeting (a PEI signed at the GLO) and do
 * not want the family to look for it in the register. Every kind at first.
 */
export interface PlanSignNoticePolicy {
  kinds: readonly StudentPlanKind[];
}

export const DEFAULT_PLAN_SIGN_NOTICE_POLICY: Readonly<PlanSignNoticePolicy> = {
  kinds: STUDENT_PLAN_KINDS,
};

/** Who signs a version of a plan: the guardians, and the student for their own PFI or PFP. */
export function planSigners(kind: StudentPlanKind): readonly ('guardian' | 'student')[] {
  return sharedWithStudent(kind) ? ['guardian', 'student'] : ['guardian'];
}

/**
 * Who hears of an approved version to sign, as the school chose: nobody when it left the kind
 * out, else whoever signs it (`planSigners`).
 */
export function planSignNotified(
  kind: StudentPlanKind,
  policy: PlanSignNoticePolicy = DEFAULT_PLAN_SIGN_NOTICE_POLICY,
): readonly ('guardian' | 'student')[] {
  return policy.kinds.includes(kind) ? planSigners(kind) : [];
}

/** The kinds the register knows, once each, in its order: an unknown or repeated one is dropped. */
export function knownPlanKinds(kinds: readonly string[]): StudentPlanKind[] {
  return STUDENT_PLAN_KINDS.filter((k) => kinds.includes(k));
}
