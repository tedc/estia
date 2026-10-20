import type { StudentPlanKind } from './vocabulary';

/**
 * PEI and PDP: restricted, versioned documents of one student. Only the section structure is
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

export const PLAN_SECTIONS: Record<StudentPlanKind, readonly PlanSection[]> = {
  pei: PEI_SECTIONS,
  pdp: PDP_SECTIONS,
};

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

/**
 * Who sees a PEI or PDP: the administration and the teachers of the student's class council
 * write new versions; the student's guardians read; nobody else, the student included.
 */
export function planAccess(
  relation: 'admin' | 'teacher' | 'guardian' | 'self' | 'none',
): PlanAccess {
  if (relation === 'admin' || relation === 'teacher') return 'write';
  if (relation === 'guardian') return 'read';
  return 'none';
}
