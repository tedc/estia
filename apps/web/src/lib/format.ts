// Labels and Italian formatting. Only presentation: rules and numbers come from the API.

/** Where the school takes justifications (HYB-4), for the choice in `/segreteria/parametri`. */
export const JUSTIFICATION_CHANNEL_CHOICES: readonly {
  value: 'register' | 'paper' | 'both';
  label: string;
  hint: string;
}[] = [
  {
    value: 'both',
    label: 'Nel registro e sul libretto',
    hint: 'La famiglia giustifica dal suo accesso, oppure porta il libretto o il modulo firmato.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'La famiglia giustifica dal suo accesso; il docente non registra giustificazioni di carta.',
  },
  {
    value: 'paper',
    label: 'Solo sul libretto',
    hint: 'La famiglia vede le assenze ma firma il libretto o il modulo; li registra il docente.',
  },
];

/** Why a student may leave with the class, or stays at school (SUB-10). */
export const EXIT_CLEARANCE_LABELS: Record<string, string> = {
  adult: 'Maggiorenne',
  family_visto: 'Visto nel registro',
  family_visto_on_paper: 'Visto sul diario',
  family_request: 'Uscita già chiesta dalla famiglia per quell’ora',
  not_required: 'La scuola non chiede il visto',
  no_visto: 'Manca il visto della famiglia',
};

/** Where the visto of a class's early exit is taken (SUB-10), for `/segreteria/parametri`. */
export const EXIT_VISTO_CHANNEL_CHOICES: readonly {
  value: 'register' | 'paper' | 'both';
  label: string;
  hint: string;
}[] = [
  {
    value: 'both',
    label: 'Nel registro e sul diario',
    hint: 'Vale la presa visione nel registro o il visto sul diario, che il docente registra.',
  },
  {
    value: 'register',
    label: 'Solo nel registro',
    hint: 'Vale solo la presa visione del genitore dal suo accesso.',
  },
  {
    value: 'paper',
    label: 'Solo sul diario',
    hint: 'Il docente registra il visto che vede sul diario o sul libretto.',
  },
];

/** The paper a justification was written on (HYB-4). */
export const PAPER_JUSTIFICATION_LABELS: Record<string, string> = {
  booklet: 'Libretto',
  form: 'Modulo stampato',
};

export const ROLE_LABELS: Record<string, string> = {
  principal: 'Dirigente',
  vice_principal: 'Vicepreside',
  teacher: 'Docente',
  class_coordinator: 'Coordinatore di classe',
  secretary: 'Segreteria',
  guardian: 'Genitore',
  student: 'Studente',
  ds_collaborator: 'Collaboratore del DS',
  dsga: 'DSGA',
  admin_assistant_students: 'Assistente amministrativo (didattica)',
  admin_assistant_staff: 'Assistente amministrativo (personale)',
  technical_assistant: 'Assistente tecnico',
  school_assistant: 'Collaboratore scolastico',
  digital_animator: 'Animatore digitale',
  civics_referent: 'Referente di educazione civica',
  inclusion_referent: 'Referente per l’inclusione',
  pcto_referent: 'Referente PCTO',
};

/** What an external tool may do with the teacher's access (PRV-2), as the consent shows it. */
export const CLIENT_SCOPE_LABELS: Record<string, { label: string; hint: string }> = {
  'assessments.read': {
    label: 'Leggere le tue verifiche e i loro studenti',
    hint: 'Solo nome e cognome: niente assenze, note, piani o famiglie.',
  },
  'grade_proposals.write': {
    label: 'Mandare voti proposti',
    hint: 'Diventano voti solo quando li confermi nel registro.',
  },
  'substitutions.read': {
    label: 'Leggere assenze del giorno, orario dei docenti e criteri delle supplenze',
    hint: 'Senza i motivi delle assenze.',
  },
  'substitution_proposals.write': {
    label: 'Mandare supplenze proposte',
    hint: 'Diventano supplenze solo quando una persona le conferma nel registro.',
  },
  'timetable.read': {
    label: 'Leggere classi, materie, cattedre, ore e desiderata per l’orario',
    hint: 'Niente voti, assenze o famiglie.',
  },
  'timetable_proposals.write': {
    label: 'Mandare un orario proposto',
    hint: 'Diventa l’orario della scuola solo quando una persona lo adotta nel registro.',
  },
};

/** The tools of this repository, as the presidenza registers them. */
export const TOOL_KIND_LABELS: Record<string, string> = {
  assessment: 'Verifica',
  substitutions: 'Supplenze',
  timetable: 'Orario',
};

export const CLIENT_GRANT_STATE_LABELS: Record<string, string> = {
  live: 'Attivo',
  used: 'Usato',
  expired: 'Scaduto',
  revoked: 'Revocato',
};

export const ATTENDANCE_LABELS: Record<string, string> = {
  absence: 'Assenza',
  late_entry: 'Entrata posticipata',
  early_exit: 'Uscita anticipata',
  hourly_absence: 'Assenza oraria',
};

export const GRADE_KIND_LABELS: Record<string, string> = {
  written: 'Scritto',
  oral: 'Orale',
  practical: 'Pratico',
  graphic: 'Grafico',
};

export const ASSESSMENT_KIND_LABELS: Record<string, string> = {
  written: 'Verifica scritta',
  oral: 'Interrogazione',
  practical: 'Prova pratica',
  graphic: 'Prova grafica',
};

/** From when the teacher may show the class the paper of a test (PRV-1). */
export const ASSESSMENT_PAPER_RELEASE_LABELS: Record<string, string> = {
  day_after: 'Dal giorno dopo la verifica',
  assessment_day: 'Dal giorno stesso della verifica',
  never: 'Mai: resta al docente e alla presidenza',
};

export const SIGNATURE_ROLE_LABELS: Record<string, string> = {
  curricular: 'titolare',
  lab_codocent: 'compresenza (ITP)',
  support: 'sostegno',
  religion: 'religione',
  substitute: 'in supplenza',
};

export const OUT_OF_CLASS_LABELS: Record<string, string> = {
  pcto: 'PCTO',
  orientation: 'Orientamento',
  help_desk: 'Sportello',
  competition: 'Gara o concorso',
  assembly: 'Assemblea',
  other: 'Altra attività',
};

export const RELIGION_LABELS: Record<string, string> = {
  catholic_religion: 'Religione cattolica',
  alternative_activity: 'Attività alternativa',
  assisted_study: 'Studio assistito',
  unassisted_study: 'Studio individuale',
  leave_school: 'Uscita dalla scuola',
};

export const EXEMPTION_LABELS: Record<string, string> = {
  physical_education_practice: 'Esonero dalla pratica di scienze motorie',
  other: 'Esonero',
};

export const PERMISSION_LABELS: Record<string, string> = {
  early_exit: 'Uscita anticipata',
  late_entry: 'Entrata posticipata',
};

/** Where a request of the family stands (HYB-5): text and colour of its tag. */
export const REQUEST_STATE_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'In attesa', tone: 'amber' },
  granted: { label: 'Accolta', tone: 'green' },
  refused: { label: 'Rifiutata', tone: 'red' },
  withdrawn: { label: 'Ritirata', tone: 'ink' },
};

/** «Nel registro» or «Su carta, firmato il 08/11/2026»: how a request of the family came. */
export function requestWhereText(r: { where: string; signedOn: string | null }): string {
  return r.where === 'paper' && r.signedOn
    ? `Modulo di carta firmato il ${formatDate(r.signedOn)}`
    : 'Chiesta nel registro';
}

export const PRESENCE_LABELS: Record<string, string> = {
  present: 'In aula',
  absent: 'Assente',
  not_yet_entered: 'Non ancora entrato',
  exited: 'Uscito',
  out_of_class: 'Fuori classe',
  not_attending_religion: 'Non si avvale di religione',
  suspended: 'Sospeso (provvedimento)',
};

export const CLASS_EVENT_LABELS: Record<string, string> = {
  class_assembly: 'Assemblea di classe',
  strike: 'Sciopero',
  field_trip: 'Uscita didattica',
  evacuation_drill: 'Prova di evacuazione',
  communication_read: 'Comunicazione letta in classe',
  other: 'Annotazione',
  work_placement: 'Stage o PCTO della classe',
  late_entry: 'Entrata posticipata della classe',
  early_exit: 'Uscita anticipata della classe',
};

export const MEASURE_KIND_LABELS: Record<string, string> = {
  warning: 'Ammonimento',
  suspension: 'Sospensione',
  suspension_with_attendance: 'Sospensione con obbligo di frequenza',
  community_service: 'Attività a favore della comunità',
  other: 'Altro provvedimento',
};

export const BODY_LABELS: Record<string, string> = {
  class_council: 'Consiglio di classe',
  school_council: 'Consiglio d’istituto',
};

export const HEALTH_LABELS: Record<string, string> = {
  life_saving_medication: 'Farmaco salvavita',
  severe_allergy: 'Allergia grave',
  other: 'Nota sanitaria',
};

export const TAG_LABELS: Record<string, string> = {
  civic_education: 'Educazione civica',
  orientation: 'Orientamento',
};

export const TEACHING_KIND_LABELS: Record<string, string> = {
  curricular: 'Curricolare',
  lab_codocent: 'Compresenza (ITP)',
  support: 'Sostegno',
  religion: 'Religione',
};

/** The school levels (ordini di scuola, ORD-2), in the order of the vocabulary. */
export const SCHOOL_LEVEL_LABELS: Record<string, string> = {
  infanzia: 'Infanzia',
  primaria: 'Primaria',
  secondaria_primo_grado: 'Secondaria di primo grado',
  secondaria_secondo_grado: 'Secondaria di secondo grado',
  cpia_alfabetizzazione: 'CPIA, alfabetizzazione',
  cpia_primo_livello: 'CPIA, primo livello',
  adulti_secondo_livello: 'Adulti, secondo livello',
};
/** The name of a school level; a value the webapp does not know yet is shown as it is. */
export const schoolLevelLabel = (level: string) => SCHOOL_LEVEL_LABELS[level] ?? level;

export const PLAN_LABELS: Record<string, string> = {
  pei: 'PEI',
  pdp: 'PDP',
  pfi: 'PFI',
  pfp: 'PFP',
};

/** The dedicated motives of a justification (student-athletes, PLAN-8). */
export const JUSTIFICATION_MOTIVE_LABELS: Record<string, string> = {
  sport_competition: 'Gara sportiva',
  sport_training: 'Allenamento o ritiro sportivo',
};

/** Where the PFP of a student-athlete stands. */
export const PFP_STATUS_LABELS: Record<string, string> = {
  none: 'PFP da scrivere',
  draft: 'PFP in bozza',
  approved: 'Approvato, da firmare',
  signed: 'Firmato dalla famiglia',
};

export const MEASURE_LABELS: Record<string, string> = {
  compensatory: 'Strumento compensativo',
  dispensatory: 'Misura dispensativa',
};

export const WEEKDAYS = [
  '',
  'Lunedì',
  'Martedì',
  'Mercoledì',
  'Giovedì',
  'Venerdì',
  'Sabato',
  'Domenica',
];
export const WEEKDAYS_SHORT = ['', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
}

/** Current time in Italy as `HH:MM`. */
export function nowClock(): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date());
}

export function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ISO weekday, 1 = Monday. */
export function weekdayOf(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay() || 7;
}

/** Monday of the week of `isoDate`. */
export function mondayOf(isoDate: string): string {
  return addDays(isoDate, 1 - weekdayOf(isoDate));
}

/** The previous or next school day (Monday to Friday). */
export function stepSchoolDay(isoDate: string, step: 1 | -1): string {
  let d = addDays(isoDate, step);
  while (weekdayOf(d) > 5) d = addDays(d, step);
  return d;
}

export function formatDate(isoDate: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/**
 * A grade said in full, for the text hidden inside it and for the name of its button (A11Y-11):
 * «sette meno, orale del 16/11/2026, Prof. Rossi: ottima esposizione». The words of the grade
 * come from the API (`spoken`); an older server gives only `written`.
 */
export function gradeDetail(
  g: {
    written: string;
    spoken?: string;
    kind: string;
    date: string;
    comment: string | null;
    cancellation?: unknown;
  },
  teacher?: string,
): string {
  const kind = (GRADE_KIND_LABELS[g.kind] ?? g.kind).toLowerCase();
  return `${g.spoken ?? g.written}, ${kind} del ${formatDate(g.date)}${teacher ? `, ${teacher}` : ''}${g.comment ? `: ${g.comment}` : ''}${g.cancellation ? '; annullato' : ''}`;
}

/** «martedì 20 ottobre» */
export function longDate(isoDate: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate.slice(0, 10)}T12:00:00Z`));
}

/** «mar 20/10» */
export function shortDate(isoDate: string): string {
  const wd = WEEKDAYS_SHORT[weekdayOf(isoDate)] ?? '';
  const [, m, d] = isoDate.slice(0, 10).split('-');
  return `${wd} ${d}/${m}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Date and time of an instant, in Italy. */
export function formatInstant(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function clockOf(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(iso));
}

export function dateOfInstant(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date(iso));
}

/**
 * The offset of Europe/Rome on a date, e.g. `+01:00`, to send an instant with its offset as the
 * API asks (`InstantSchema`).
 */
export function romeOffset(isoDate: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Europe/Rome',
    timeZoneName: 'longOffset',
  }).formatToParts(new Date(`${isoDate}T12:00:00Z`));
  const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+01:00';
  return name === 'GMT' ? '+00:00' : name.replace('GMT', '');
}

export function formatMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

export function hours(minutes: number): string {
  const h = minutes / 60;
  return `${Number.isInteger(h) ? h : h.toFixed(1).replace('.', ',')} h`;
}

export function formatAverage(value: number | null | undefined): string {
  return value === null || value === undefined ? '–' : value.toFixed(2).replace('.', ',');
}

export function ordinal(slot: number): string {
  return `${slot}ª`;
}

export function initials(givenName: string, familyName: string): string {
  return `${familyName.charAt(0)}${givenName.charAt(0)}`.toUpperCase();
}

export function fullName(p: { givenName: string; familyName: string }): string {
  return `${p.familyName} ${p.givenName}`;
}

/** Sort people as a class register does: by family name, then given name. */
export function byName<T extends { givenName: string; familyName: string }>(a: T, b: T): number {
  return (
    a.familyName.localeCompare(b.familyName, 'it') || a.givenName.localeCompare(b.givenName, 'it')
  );
}

export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function minutesOfClock(clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export const END_REASON_LABELS: Record<string, string> = {
  transferred: 'Trasferimento ad altra scuola',
  withdrawn: 'Ritiro',
  class_change: 'Cambio di classe',
  year_end: 'Fine dell’anno',
  other: 'Altro motivo',
};

/** Why a student has their own monte ore (TT-2). */
export const ANNUAL_MINUTES_REASON_LABELS: Record<string, string> = {
  reduced_timetable: 'Orario ridotto (PEI, PDP, delibera del consiglio di classe)',
  religion_opt_out: 'Non si avvale della religione cattolica ed esce da scuola',
  exemption: 'Esonero da alcune lezioni',
  other: 'Altro atto',
};

/** Minutes as hours, «600 ore» or «600,5 ore». */
export function formatHours(minutes: number): string {
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${String(hours).replace('.', ',')} ore`;
}

export const ADHESION_KIND_LABELS: Record<string, string> = {
  strike: 'Sciopero',
  union_assembly: 'Assemblea sindacale',
  other: 'Adesione',
};

export const ADHESION_CHOICE_LABELS: Record<string, string> = {
  join: 'Aderisco',
  not_join: 'Non aderisco',
  undecided: 'Non ho ancora deciso',
};

export const PROTOCOL_DIRECTION_LABELS: Record<string, string> = {
  incoming: 'In entrata',
  outgoing: 'In uscita',
  internal: 'Interno',
};

/** How the daily register of protocol goes to preservation (PROT-1). */
export const PRESERVATION_MODE_LABELS: Record<string, string> = {
  service: 'Dal registro, al conservatore collegato',
  manual: 'A mano, sul portale del conservatore',
};

export const PRESERVATION_STATUS_LABELS: Record<string, string> = {
  pending: 'In invio',
  sent: 'Conservato',
  failed: 'Rifiutato',
};

export const NOTICE_KIND_LABELS: Record<string, string> = {
  decree: 'Decreto',
  deliberation: 'Delibera',
  call: 'Bando o avviso',
  ranking: 'Graduatoria',
  award: 'Aggiudicazione',
  other: 'Altro atto',
};

export const NOTICE_STATUS_LABELS: Record<string, string> = {
  scheduled: 'Programmato',
  published: 'In pubblicazione',
  archived: 'In archivio',
  cancelled: 'Annullato',
};

export const STAFF_REQUEST_KIND_LABELS: Record<string, string> = {
  holiday: 'Ferie',
  paid_permit: 'Permesso retribuito',
  personal_permit: 'Permesso per motivi personali o familiari',
  short_permit: 'Permesso breve (da recuperare)',
  law_104_permit: 'Permesso L. 104/1992',
  union_permit: 'Permesso sindacale',
  leave: 'Congedo',
  illness: 'Malattia',
  strike: 'Sciopero',
  certificate: 'Certificato o dichiarazione',
};

export const STAFF_CERTIFICATE_FORM_LABELS: Record<string, string> = {
  digital: 'Documento informatico',
  paper: 'Su carta, da firmare a mano',
};

export const STAFF_CERTIFICATE_KIND_LABELS: Record<string, string> = {
  service: 'Certificato di servizio',
  declaration: 'Dichiarazione',
};

export const STAFF_REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: 'In attesa',
  approved: 'Accolta',
  rejected: 'Respinta',
  recorded: 'Registrata',
};

export const PAYMENT_PURPOSE_LABELS: Record<string, string> = {
  contribution: 'Contributo',
  trip: 'Uscita o viaggio',
  insurance: 'Assicurazione',
  other: 'Altro',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  to_pay: 'Da pagare',
  paid: 'Pagato',
  expired: 'Scaduto',
  cancelled: 'Annullato',
  refunded: 'Rimborsato',
};

/** Tag colour of a payment: amber to pay, green paid, red expired, ink refunded. */
export const PAYMENT_TONE: Record<string, string> = {
  to_pay: 'amber',
  paid: 'green',
  expired: 'red',
  cancelled: '',
  refunded: 'ink',
};

/** «12,50 €» from cents. */
export function euro(cents: number): string {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

export const BODY_KIND_LABELS: Record<string, string> = {
  class_council: 'Consiglio di classe',
  teachers_board: 'Collegio dei docenti',
  department: 'Dipartimento',
  school_council: 'Consiglio d’istituto',
  executive_board: 'Giunta esecutiva',
  guarantee_body: 'Organo di garanzia',
  committee: 'Comitato',
  glo: 'GLO',
};

export const BODY_ROLE_LABELS: Record<string, string> = {
  chair: 'Presidente',
  secretary: 'Segretario',
  teacher: 'Docente',
  parent_rep: 'Rappresentante dei genitori',
  student_rep: 'Rappresentante degli studenti',
  staff_rep: 'Rappresentante del personale',
  member: 'Componente',
};

/** The kinds of the assignments of the organigram (incarichi), as section titles. */
export const STAFF_ASSIGNMENT_KIND_LABELS: Record<string, string> = {
  deputy: 'Collaboratori del dirigente',
  site_head: 'Responsabili di plesso',
  strategic_function: 'Funzioni strumentali',
  referent: 'Referenti',
  pcto_tutor: 'Tutor PCTO',
  work_placement_tutor: 'Tutor di stage',
  digital_animator: 'Animatore digitale',
  safety: 'Figure della sicurezza',
  other: 'Altri incarichi',
};

export const DOCUMENT_KIND_LABELS: Record<string, string> = {
  work_plan: 'Piano di lavoro',
  taught_programme: 'Programma svolto',
  final_report: 'Relazione finale',
  may_15_document: 'Documento del 15 maggio',
  custom: 'Da un modello della scuola',
};

export const DOCUMENT_STATUS_LABELS: Record<string, string> = {
  draft: 'Bozza',
  submitted: 'Consegnato',
  approved: 'Approvato',
};

export const OUTCOME_LABELS: Record<string, string> = {
  admitted: 'Ammesso alla classe successiva',
  not_admitted: 'Non ammesso',
  suspended_judgement: 'Giudizio sospeso',
  year_not_valid: 'Anno non valido per le assenze',
};

/** What the tabellone published to the families says of a student (SCR-3). */
export const PUBLISHED_OUTCOME_LABELS: Record<string, string> = {
  admitted: 'Ammesso',
  not_admitted: 'Non ammesso',
  suspended_judgement: 'Sospensione del giudizio',
  pending: 'Esito in attesa',
};

export const CONSENT_KIND_LABELS: Record<string, string> = {
  authorisation: 'Autorizzazione',
  photo_release: 'Liberatoria per foto e video',
  participation: 'Adesione',
  other: 'Modulo',
};

export const FIELD_TRIP_KIND_LABELS: Record<string, string> = {
  outing: 'Uscita didattica',
  study_trip: 'Viaggio d’istruzione',
};

export const CLOSURE_KIND_LABELS: Record<string, string> = {
  local_holiday: 'Festa del patrono',
  vacation: 'Vacanza',
  school_closure: 'Chiusura della scuola',
  suspension: 'Sospensione delle lezioni',
};

/** Presenze del personale (PERS-13): how the school records presence. */
export const CLOCK_RECORDING_LABELS: Record<string, string> = {
  paper: 'Solo il foglio firme',
  digital: 'Solo le timbrature del rilevatore',
  both: 'Foglio firme e rilevatore',
};

export const CLOCK_SOURCE_LABELS: Record<string, string> = {
  sheet: 'Foglio firme',
  device: 'Rilevatore (file)',
  api: 'Rilevatore (API)',
  manual: 'A mano',
};

export const CLOCK_DIRECTION_LABELS: Record<string, string> = {
  in: 'Entrata',
  out: 'Uscita',
};

export const SCHEDULE_KIND_LABELS: Record<string, string> = {
  shift: 'Turno',
  return: 'Rientro',
};

/** The day of a person; the last two are to correct before closing the month. */
export const ATTENDANCE_DAY_LABELS: Record<string, string> = {
  off: 'Libero',
  absent: 'Assente',
  worked: 'Presente',
  closed: 'Scuola chiusa',
  future: 'Da venire',
  missing: 'Senza timbrature',
  unpaired: 'Timbratura spaiata',
};

export const REST_REQUEST_STATUS_LABELS: Record<string, string> = {
  pending: 'In attesa',
  approved: 'Concesso',
  rejected: 'Respinto',
};

/** «ottobre 2026» from `2026-10`. */
export function monthLabel(month: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-15T12:00:00Z`));
}

/** The month before `YYYY-MM`. */
export function previousMonth(month: string): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

/** A balance of the hour bank: «+1 h» owed, «−30 min» of credit. */
export function formatSignedMinutes(minutes: number): string {
  if (minutes === 0) return '0 min';
  return `${minutes > 0 ? '+' : '−'}${formatMinutes(Math.abs(minutes))}`;
}

export const SUPPORT_KIND_LABELS: Record<string, string> = {
  recovery_course: 'Corso di recupero',
  help_desk: 'Sportello',
  enrichment: 'Potenziamento',
};

export const SUPPORT_OUTCOME_LABELS: Record<string, string> = {
  recovered: 'Recuperato',
  partially_recovered: 'Recuperato in parte',
  not_recovered: 'Non recuperato',
};

export const NOTIFICATION_KIND_LABELS: Record<string, string> = {
  grade: 'Un voto nuovo',
  absence: 'Un’assenza, un ritardo o un’uscita',
  note: 'Una nota',
  communication: 'Una comunicazione o una circolare',
  meeting: 'Un colloquio',
  consent_request: 'Un modulo da firmare',
  message: 'Un messaggio',
  payment: 'Un avviso di pagamento',
  appointment: 'Una nomina da accettare',
  substitution: 'Una supplenza da fare',
  staff_request: 'Una domanda allo sportello del personale',
  staff_certificate: 'Un certificato della segreteria del personale',
  plan_to_sign: 'Un documento da firmare',
  plan_deadline: 'Una scadenza di PEI, PDP o PFI in arrivo',
  account_notice: 'Un avviso sul tuo account',
  sign_in_lockout: 'Troppi tentativi di accesso con la password',
  mad_limit: 'Il modulo delle messe a disposizione ha raggiunto un limite del giorno',
};

/** Who gets the reminder of a plan deadline (PLAN-6). */
export const PLAN_REMINDER_RECIPIENT_LABELS: Record<string, string> = {
  inclusion_referent: 'Il referente per l’inclusione (PEI e PDP)',
  coordinator: 'Il coordinatore della classe',
  pfi_tutor: 'Il tutor del PFI (solo PFI)',
  principal: 'Il dirigente',
};

/** What a push says on the lock screen, as the school chooses (NOT-3). */
export const PUSH_DETAIL_LABELS: Record<string, string> = {
  kind: 'Il tipo di novità («Un nuovo voto sul registro»)',
  generic: 'Solo che c’è una novità',
};

export const NOTIFICATION_CHANNEL_LABELS: Record<string, string> = {
  email: 'Email',
  push: 'Notifica sul telefono',
};

export const NOTIFICATION_MODE_LABELS: Record<string, string> = {
  immediate: 'Subito',
  digest: 'Nel riepilogo del giorno',
  off: 'Mai',
};

export const RISK_SIGNAL_LABELS: Record<string, string> = {
  absences: 'molte assenze',
  grades_falling: 'voti in calo',
  notes: 'note disciplinari',
  insufficient_subjects: 'più materie insufficienti',
};

/** Who reads the dropout-risk signals (`dropoutAudience` of `/school/risk-settings`, STAT-1). */
export const DROPOUT_AUDIENCE_LABELS: Record<string, string> = {
  class_teachers: 'I docenti della classe e l’amministrazione',
  coordinator: 'Solo il coordinatore di classe e la presidenza',
  presidenza: 'Solo la presidenza',
  off: 'Nessuno: i segnali non si calcolano',
};

export const RESOURCE_KIND_LABELS: Record<string, string> = {
  room: 'Aula',
  lab: 'Laboratorio',
  gym: 'Palestra',
  device: 'Dispositivo',
  other: 'Altro',
};

export const ADOPTION_KIND_LABELS: Record<string, string> = {
  new_adoption: 'Nuova adozione',
  confirmation: 'Conferma',
};

/** The format of a textbook (DM 781/2013): tipo a, b, c. */
export const TEXTBOOK_FORMAT_LABELS: Record<string, string> = {
  print_with_digital: 'Cartaceo con contenuti digitali',
  mixed: 'Misto, cartaceo e digitale',
  digital: 'Solo digitale',
};

/** Where the books of a class stand against the cap: words, not only a colour. */
export const CAP_VERDICT_LABELS: Record<string, [string, string]> = {
  no_cap: ['Tetto non impostato', ''],
  within: ['Entro il tetto', 'green'],
  covered: ['Coperto dalla delibera motivata', 'green'],
  needs_motivation: ['Serve la delibera motivata', 'amber'],
  over_tolerance: ['Oltre lo sforamento ammesso', 'red'],
};

/** The state of a copy lent by the school (comodato d'uso). */
export const TEXTBOOK_COPY_CONDITION_LABELS: Record<string, string> = {
  new: 'Nuova',
  good: 'Buona',
  worn: 'Usurata',
  damaged: 'Danneggiata',
  lost: 'Persa',
};

export const TEXTBOOK_LOAN_REQUEST_STATUS_LABELS: Record<string, [label: string, tone: string]> = {
  submitted: ['Presentata', 'amber'],
  granted: ['Accolta', 'green'],
  refused: ['Non accolta', 'red'],
};

export const TEXTBOOK_LOAN_CRITERION_LABELS: Record<string, { label: string; hint: string }> = {
  isee: { label: 'ISEE più basso', hint: 'Chi non lo dichiara viene dopo' },
  dependent_children: {
    label: 'Più figli a carico',
    hint: 'Chi non lo dichiara viene dopo',
  },
  first_year: { label: 'Prima classe', hint: 'Gli studenti del primo anno prima degli altri' },
  submitted_at: { label: 'Ordine di arrivo', hint: 'Chi ha presentato prima la domanda' },
};

export const TEXTBOOK_AID_KIND_LABELS: Record<string, string> = {
  contribution: 'Contributo',
  voucher: 'Buono libri',
};

export const TEXTBOOK_NOT_ADMITTED_LABELS: Record<string, string> = {
  over_isee: 'ISEE oltre la soglia della scuola',
  isee_missing: 'ISEE non dichiarato',
};

/** The separator of the CSV of the adoptions (TXT-4). */
export const TEXTBOOK_EXPORT_SEPARATOR_LABELS: Record<string, string> = {
  semicolon: 'Punto e virgola (Excel in italiano)',
  comma: 'Virgola',
  tab: 'Tabulazione',
};

export const STUDY_GROUP_LABELS: Record<string, string> = {
  religion: 'Religione cattolica',
  religion_alternative: 'Attività alternativa',
  articulation: 'Articolazione',
  language: 'Lingua',
  custom: 'Altro gruppo',
};

/** Why a teacher is proposed for a substitution (`reasons` of the cover dashboard). */
export const COVER_REASON_LABELS: Record<string, string> = {
  available: 'a disposizione',
  freed: 'la sua classe è fuori',
  owes_hours: 'deve recuperare ore',
  extra_hour: 'ora eccedente',
  teaches_class: 'insegna nella classe',
  same_section: 'insegna nella sezione',
  at_school: 'già a scuola',
  campus_change: 'cambio di plesso',
  support_teacher: 'docente di sostegno',
  support_in_class: 'sostegno in classe',
  followed_student_absent: 'studente seguito assente',
  enhancement: 'potenziamento',
  project: 'ora di progetto',
  support_disposal: 'ora «D» del sostegno',
  check_campus: 'verifica la sede',
};

/**
 * The criteria the cover dashboard can rank by (`COVER_CRITERIA`): what each one means, for the
 * presidenza that chooses which to use and in which order.
 */
export const COVER_CRITERION_LABELS: Record<string, { label: string; hint: string }> = {
  support_for_support: {
    label: 'Sostegno per il sostegno',
    hint: 'Se manca un docente di sostegno, prima gli altri docenti di sostegno',
  },
  same_campus: {
    label: 'Stesso plesso',
    hint: 'Ultimo chi dovrebbe spostarsi di plesso tra un’ora e l’altra',
  },
  no_extra_cost: {
    label: 'Senza ore eccedenti',
    hint: 'Prima chi non costa un’ora in più: a disposizione, classe fuori, ore da recuperare',
  },
  support_stays_in_class: {
    label: 'Il sostegno resta in classe',
    hint: 'Ultimo il docente di sostegno già in classe con il suo studente',
  },
  teaches_class: { label: 'Insegna nella classe', hint: 'Prima chi conosce già la classe' },
  same_section: { label: 'Insegna nella sezione', hint: 'Prima chi insegna nello stesso corso' },
  availability_type: {
    label: 'Ore a disposizione',
    hint: 'Prima le ore a disposizione, nell’ordine dei tipi qui sotto',
  },
  freed: {
    label: 'Ora liberata',
    hint: 'Prima chi è libero perché la sua classe è fuori o i suoi studenti sono assenti',
  },
  owes_hours: { label: 'Ore da recuperare', hint: 'Prima chi deve recuperare più minuti' },
  at_school: { label: 'Già a scuola', hint: 'Prima chi è a scuola prima o subito dopo l’ora' },
  fewest_substitutions: {
    label: 'Meno supplenze nel mese',
    hint: 'Prima chi ne ha fatte meno questo mese, per dividere il carico',
  },
};

/** Cents from an amount in euro written the Italian way («1.234,56», «1234.5», «€ 80»); null if not a number. */
export function parseEuro(text: string): number | null {
  let t = text.replace(/[€\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

export const MOF_FUND_KIND_LABELS: Record<string, string> = {
  school_fund: 'Fondo dell’istituzione scolastica (FIS)',
  strategic_functions: 'Funzioni strumentali',
  ata_specific_tasks: 'Incarichi specifici ATA',
  extra_hours: 'Ore eccedenti per la sostituzione dei colleghi',
  sports: 'Attività complementari di educazione fisica',
  risk_areas: 'Aree a rischio e a forte processo immigratorio',
  staff_valorisation: 'Valorizzazione del personale',
  other: 'Altro',
};

export const APPOINTMENT_STATUS_LABELS: Record<string, string> = {
  issued: 'Da accettare',
  accepted: 'Accettata',
  declined: 'Rifiutata',
};

/** What the register knows that a line of the bargaining pays (COMP-4). */
export const REPORT_SOURCE_LABELS: Record<string, string> = {
  recovery_course: 'Incontri dei corsi di recupero',
  help_desk: 'Incontri degli sportelli',
  enrichment: 'Incontri dei corsi di potenziamento',
  pcto_tutoring: 'Attività PCTO registrate da tutor',
  cover_extra_hours: 'Ore eccedenti di supplenza',
};

/** How the minutes of a proposed report become whole hours. */
export const REPORT_HOUR_ROUNDING_LABELS: Record<string, string> = {
  down: 'Per difetto: mai un’ora non svolta',
  nearest: 'All’ora più vicina',
  up: 'Per eccesso',
};

export const REPORT_STATE_LABELS: Record<string, string> = {
  submitted: 'Rendiconto da verificare',
  approved: 'Rendiconto approvato',
  rejected: 'Rendiconto da rifare',
  paid: 'Pagato',
};

export const STAFF_QUALIFICATION_LABELS: Record<string, string> = {
  teacher: 'Docente',
  religion_teacher: 'Docente di religione cattolica',
  principal: 'Dirigente scolastico',
  dsga: 'DSGA',
  admin_assistant: 'Assistente amministrativo',
  technical_assistant: 'Assistente tecnico',
  school_assistant: 'Collaboratore scolastico',
  cook: 'Cuoco',
  nurse: 'Infermiere',
  wardrobe_keeper: 'Guardarobiere',
  farm_worker: 'Operatore dei servizi agrari',
  other: 'Altro',
  school_operator: 'Operatore scolastico',
  officer: 'Funzionario',
};

export const EMPLOYMENT_KIND_LABELS: Record<string, string> = {
  permanent: 'Tempo indeterminato',
  fixed_term_august: 'Tempo determinato fino al 31 agosto',
  fixed_term_june: 'Tempo determinato fino al 30 giugno',
  short_term: 'Supplenza breve e saltuaria',
  other: 'Altro',
};

/** The groups of contracts with the same illness rules (PERS-12). */
export const EMPLOYMENT_GROUP_LABELS: Record<string, string> = {
  permanent: 'Tempo indeterminato',
  fixed_term: 'Tempo determinato (annuale o fino al 30 giugno)',
  short_term: 'Supplenza breve e saltuaria',
};

/**
 * Who may publish communications to a scope (`CommunicationSettings`), for the presidenza that
 * chooses it. The administration always may: «Solo la presidenza» means nobody else.
 */
export const PUBLISH_RULE_LABELS: Record<string, string> = {
  admin: 'Solo la presidenza e la segreteria',
  site_head: 'Anche il referente di quel plesso',
  coordinator: 'Anche il coordinatore della classe',
  class_teachers: 'Anche ogni docente della classe',
  staff: 'Anche tutto il personale',
};

export const NOTE_KIND_LABELS: Record<string, string> = {
  disciplinary: 'Disciplinare',
  didactic: 'Didattica',
};

/** The name of a note: the school's category, or the kind for a note without one. */
export function noteLabel(note: { kind: string; category: { label: string } | null }): string {
  return note.category?.label ?? NOTE_KIND_LABELS[note.kind] ?? note.kind;
}

/** The kinds of wish (desiderata) for the timetable a school may take (ORA-5). */
export const WISH_KIND_LABELS: Record<string, string> = {
  free_day: 'Giorno libero fra alcuni giorni',
  start_from: 'Ingresso da un’ora (per esempio dalla 2ª)',
  end_by: 'Uscita entro un’ora',
};

/** Where a convocation of a substitute is (PERS-9). */
export const CONVOCATION_STATE_LABELS: Record<string, string> = {
  pending: 'In attesa',
  expired: 'Scaduta senza risposta',
  accepted: 'Accettata',
  refused: 'Rinuncia',
  withdrawn: 'Ritirata',
};

/** Where a messa a disposizione stands (PERS-10). */
export const MAD_STATE_LABELS: Record<string, string> = {
  unconfirmed: 'Da confermare',
  lapsed: 'Mai confermata',
  active: 'Valida',
  superseded: 'Sostituita',
  expired: 'Scaduta',
  erased: 'Dati cancellati',
  cancelled: 'Annullata',
};

export const MAD_CONVOCATION_STATE_LABELS: Record<string, string> = {
  pending: 'In attesa di risposta',
  expired: 'Scaduta senza risposta',
  accepted: 'Accettata',
  refused: 'Rinuncia',
  withdrawn: 'Ritirata',
};

/** The e-mail of a convocation, as the worker left it. */
export const CONVOCATION_MAIL_LABELS: Record<string, string> = {
  pending: 'email in invio',
  sent: 'email inviata',
  failed: 'email non recapitata',
};

export const MAD_MAIL_LABELS: Record<string, string> = {
  pending: 'Email in partenza',
  sent: 'Email inviata',
  failed: 'Email non recapitata',
};

export const MAD_ORDER_LABELS: Record<string, { label: string; hint: string }> = {
  received: { label: 'In ordine di arrivo', hint: 'Prima chi ha confermato prima (protocollo).' },
  family_name: { label: 'Per cognome', hint: 'In ordine alfabetico.' },
};

/**
 * The attendance strip of the roll call in words, for screen readers (the strip is only drawn):
 * «3 assenze, 2 entrate o uscite fuori orario negli ultimi 30 giorni».
 */
export function recentAttendanceText(absences: number, timed: number, days: number): string {
  const a = absences === 1 ? '1 assenza' : `${absences} assenze`;
  const t =
    timed === 1 ? '1 entrata o uscita fuori orario' : `${timed} entrate o uscite fuori orario`;
  return `${a}, ${t} negli ultimi ${days} giorni`;
}

/**
 * The state of the absence limit in words, not only in amber or red (WCAG 1.4.1). The status and
 * the remaining minutes come from the API, with the thresholds the school chose.
 */
export function validityStatusText(v: {
  status: 'ok' | 'at_risk' | 'over_limit' | 'unknown';
  remainingMinutes: number | null;
}): string | null {
  if (v.status === 'over_limit') return 'Limite superato: serve una deroga del consiglio';
  if (v.status === 'at_risk')
    return v.remainingMinutes !== null
      ? `A rischio: restano ${formatMinutes(Math.max(0, v.remainingMinutes))}`
      : 'A rischio';
  return null;
}

/**
 * The count next to a menu item in words, for screen readers: «, 3 cose da fare» (the number
 * alone, «Oggi 3», says nothing; its amber says it only by colour).
 */
export function navCountText(
  count: number | string,
  what?: readonly [singular: string, plural: string],
): string {
  if (!what) return `, ${count}`;
  return `, ${count} ${Number(count) === 1 ? what[0] : what[1]}`;
}

/** Where an expected document of a delivery campaign stands (DOC-4), with the tone of its tag. */
export const DELIVERY_STATE_LABELS: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Da consegnare', tone: 'amber' },
  overdue: { label: 'In ritardo', tone: 'red' },
  returned: { label: 'Restituito', tone: 'amber' },
  delivered: { label: 'Consegnato', tone: 'green' },
  delivered_late: { label: 'Consegnato in ritardo', tone: 'accent' },
};

export const DELIVERY_CAMPAIGN_STATUS_LABELS: Record<string, { label: string; tone: string }> = {
  open: { label: 'Aperta', tone: 'accent' },
  closed: { label: 'Chiusa', tone: '' },
  cancelled: { label: 'Annullata', tone: 'red' },
};

/** Who hands in the documents of a campaign, by the scope of its template. */
export const DELIVERY_AUDIENCE_LABELS: Record<string, string> = {
  teaching_teachers: 'Il docente di ogni cattedra',
  class_coordinators: 'Il coordinatore di ogni classe',
  people: 'Le persone scelte',
  project_referents: 'Il referente di ogni progetto',
};
