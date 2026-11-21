import { SCHOOL_LEVEL_YEARS } from './school-levels';
import { checkJudgementScale } from './scrutiny';
import type {
  BehaviourForm,
  EvaluationForm,
  FamilyJudgementVisibility,
  LevelClosure,
  SchoolLevel,
} from './vocabulary';

/**
 * The rules of a school level (ORD-3): what the law fixes for every school of that level, and
 * the few values the school decides. The functions of the register ask «the rules of this class»
 * (`schoolLevelRules`) instead of checking `level === 5`.
 *
 * Every value of `LEGAL_SCHOOL_LEVEL_RULES` cites its norm in `SCHOOL_LEVEL_RULE_SOURCES`; a value
 * collected from secondary sources says «da verificare» and waits for ORD-30 (checked against the
 * official text and a school of that level) before it goes to production.
 */
export interface SchoolLevelRules {
  schoolLevel: SchoolLevel;
  /** Years of course (periods for the adults); `null` for the infanzia (sections, no year). */
  years: { min: number; max: number } | null;
  /** The year that closes the level: `null` without years. */
  finalYear: number | null;
  /** How learning is evaluated. */
  evaluation: EvaluationForm;
  /** The judgements in order, best first: empty unless `evaluation` is `judgements`. */
  judgementScale: readonly string[];
  /** Mark from which a subject is sufficient: only with marks in tenths, otherwise `null`. */
  passMark: number | null;
  /** How behaviour is evaluated. */
  behaviour: BehaviourForm;
  /** The judgements of behaviour, best first: empty unless `behaviour` is `judgement`. */
  behaviourScale: readonly string[];
  /** What closes the final year. */
  finalOutcome: LevelClosure;
  /** Whether the school credit is given, and in which years (empty: no credit). */
  creditYears: readonly number[];
  /** Whether the judgement may be suspended (debts recovered before the next year). */
  suspendedJudgement: boolean;
  /** Most insufficient subjects for a suspension: only where there is a suspension. */
  maxDebtSubjects: number | null;
  /** Share of the personal annual hours to attend for a valid year; `null` where there is none. */
  attendanceShare: number | null;
  /** Hours a year of Educazione civica; `null` where the law sets no hours. */
  civicEducationHours: number | null;
  /** Hours a year of orientation; `null` where the law sets no hours. */
  orientationHours: number | null;
  /** Years where only curricular orientation hours count (the register shows only those). */
  orientationCurricularYears: readonly number[];
  /** Years at whose end the competences are certified. */
  competenceCertificationYears: readonly number[];
  /** Students for each companion on a trip. */
  studentsPerCompanion: number;
  /**
   * How everyday tests are evaluated (ORD-8): judgements or marks in tenths, the school's choice
   * wherever the level is evaluated; `none` only where it is not (infanzia).
   */
  dailyEvaluation: EvaluationForm;
  /** The judgements of everyday tests, best first: empty unless `dailyEvaluation` is `judgements`. */
  dailyJudgementScale: readonly string[];
  /** What the family sees of those judgements between one period and the next (ORD-8). */
  familyDailyJudgements: FamilyJudgementVisibility;
}

/** The values the school may change for a level; everything else is fixed by the law. */
export const SCHOOL_LEVEL_CHANGEABLE = [
  'judgementScale',
  'behaviourScale',
  'passMark',
  'maxDebtSubjects',
  'civicEducationHours',
  'orientationHours',
  'studentsPerCompanion',
  'dailyEvaluation',
  'dailyJudgementScale',
  'familyDailyJudgements',
] as const;
export type SchoolLevelChangeable = (typeof SCHOOL_LEVEL_CHANGEABLE)[number];

/**
 * What a school changes for one of its levels; a value left out or `null` keeps the school's
 * own default (the `schools` row) or, where the school has none, the law's.
 */
export type SchoolLevelOverrides = {
  judgementScale?: readonly string[] | null;
  behaviourScale?: readonly string[] | null;
  passMark?: number | null;
  maxDebtSubjects?: number | null;
  civicEducationHours?: number | null;
  orientationHours?: number | null;
  studentsPerCompanion?: number | null;
  dailyEvaluation?: EvaluationForm | null;
  dailyJudgementScale?: readonly string[] | null;
  familyDailyJudgements?: FamilyJudgementVisibility | null;
};

/**
 * The school-wide values of today (the `schools` row): they stay the default of every level where
 * the law has that value, so a school that changes nothing per level keeps working as before.
 */
export interface SchoolWideRules {
  passMark: number;
  maxDebtSubjects: number;
  civicEducationHours: number;
  orientationHours: number;
  studentsPerCompanion: number;
}

/** Where a value comes from, for the screen that shows the norm beside it (ORD-33). */
export interface RuleSource {
  /** The norm, as the school reads it («D.Lgs. 62/2017, art. 5, c. 1»). */
  norm: string;
  /** Collected from secondary sources: to be checked with ORD-30 before production. */
  toVerify: boolean;
}

/**
 * The judgements of the primaria from 2024/25 (L. 150/2024 and OM 3 del 9/1/2025): six synthetic
 * judgements, best first. Also the starting scale of the behaviour of the primaria, which the
 * collegio may describe in its own words (D.Lgs. 62/2017, art. 2, c. 5).
 */
export const PRIMARY_JUDGEMENTS = [
  'Ottimo',
  'Distinto',
  'Buono',
  'Discreto',
  'Sufficiente',
  'Non sufficiente',
] as const;

const NO_YEARS: readonly number[] = [];

function base(
  schoolLevel: SchoolLevel,
): Pick<SchoolLevelRules, 'schoolLevel' | 'years' | 'finalYear'> {
  const years = SCHOOL_LEVEL_YEARS[schoolLevel];
  return { schoolLevel, years, finalYear: years ? years.max : null };
}

/**
 * The rules of each level as the law gives them. The norm of every value is in
 * `SCHOOL_LEVEL_RULE_SOURCES`, field by field; here only what the code needs to read them.
 */
export const LEGAL_SCHOOL_LEVEL_RULES: Readonly<Record<SchoolLevel, SchoolLevelRules>> = {
  // Scuola dell'infanzia: no evaluation, no outcome (Indicazioni nazionali 2012, DM 254/2012),
  // civic education as awareness, without hours (L. 92/2019, art. 4).
  infanzia: {
    ...base('infanzia'),
    evaluation: 'none',
    judgementScale: [],
    passMark: null,
    behaviour: 'none',
    behaviourScale: [],
    finalOutcome: 'none',
    creditYears: NO_YEARS,
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: null,
    civicEducationHours: null,
    orientationHours: null,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: NO_YEARS,
    studentsPerCompanion: 15,
    dailyEvaluation: 'none',
    dailyJudgementScale: [],
    familyDailyJudgements: 'none',
  },
  primaria: {
    ...base('primaria'),
    evaluation: 'judgements',
    judgementScale: PRIMARY_JUDGEMENTS,
    passMark: null,
    behaviour: 'judgement',
    behaviourScale: PRIMARY_JUDGEMENTS,
    finalOutcome: 'next_level',
    creditYears: NO_YEARS,
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: null,
    civicEducationHours: 33,
    orientationHours: null,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: [5],
    studentsPerCompanion: 15,
    dailyEvaluation: 'judgements',
    dailyJudgementScale: PRIMARY_JUDGEMENTS,
    familyDailyJudgements: 'chosen',
  },
  secondaria_primo_grado: {
    ...base('secondaria_primo_grado'),
    evaluation: 'tenths',
    judgementScale: [],
    passMark: 6,
    behaviour: 'tenths',
    behaviourScale: [],
    finalOutcome: 'first_cycle_exam',
    creditYears: NO_YEARS,
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: 3 / 4,
    civicEducationHours: 33,
    orientationHours: 30,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: [3],
    studentsPerCompanion: 15,
    dailyEvaluation: 'tenths',
    dailyJudgementScale: [],
    familyDailyJudgements: 'chosen',
  },
  secondaria_secondo_grado: {
    ...base('secondaria_secondo_grado'),
    evaluation: 'tenths',
    judgementScale: [],
    passMark: 6,
    behaviour: 'tenths',
    behaviourScale: [],
    finalOutcome: 'state_exam',
    creditYears: [3, 4, 5],
    suspendedJudgement: true,
    maxDebtSubjects: 3,
    attendanceShare: 3 / 4,
    civicEducationHours: 33,
    orientationHours: 30,
    orientationCurricularYears: [3, 4, 5],
    competenceCertificationYears: [2],
    studentsPerCompanion: 15,
    dailyEvaluation: 'tenths',
    dailyJudgementScale: [],
    familyDailyJudgements: 'chosen',
  },
  cpia_alfabetizzazione: {
    ...base('cpia_alfabetizzazione'),
    evaluation: 'judgements',
    judgementScale: ['Livello raggiunto', 'Livello non raggiunto'],
    passMark: null,
    behaviour: 'none',
    behaviourScale: [],
    finalOutcome: 'level_certificate',
    creditYears: NO_YEARS,
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: null,
    civicEducationHours: null,
    orientationHours: null,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: NO_YEARS,
    studentsPerCompanion: 15,
    dailyEvaluation: 'judgements',
    dailyJudgementScale: ['Livello raggiunto', 'Livello non raggiunto'],
    familyDailyJudgements: 'chosen',
  },
  cpia_primo_livello: {
    ...base('cpia_primo_livello'),
    evaluation: 'tenths',
    judgementScale: [],
    passMark: 6,
    behaviour: 'none',
    behaviourScale: [],
    finalOutcome: 'level_certificate',
    creditYears: NO_YEARS,
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: 7 / 10,
    civicEducationHours: 33,
    orientationHours: null,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: [1, 2],
    studentsPerCompanion: 15,
    dailyEvaluation: 'tenths',
    dailyJudgementScale: [],
    familyDailyJudgements: 'chosen',
  },
  adulti_secondo_livello: {
    ...base('adulti_secondo_livello'),
    evaluation: 'tenths',
    judgementScale: [],
    passMark: 6,
    behaviour: 'none',
    behaviourScale: [],
    finalOutcome: 'state_exam',
    creditYears: [2, 3],
    suspendedJudgement: false,
    maxDebtSubjects: null,
    attendanceShare: 7 / 10,
    civicEducationHours: 33,
    orientationHours: null,
    orientationCurricularYears: NO_YEARS,
    competenceCertificationYears: NO_YEARS,
    studentsPerCompanion: 15,
    dailyEvaluation: 'tenths',
    dailyJudgementScale: [],
    familyDailyJudgements: 'chosen',
  },
};

type SourcedField = Exclude<keyof SchoolLevelRules, 'schoolLevel'>;

const VERIFY = (norm: string): RuleSource => ({ norm, toVerify: true });
const LAW = (norm: string): RuleSource => ({ norm, toVerify: false });

const YEARS_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('D.Lgs. 59/2004, art. 2; DPR 89/2009, art. 2 (sezioni, senza anno di corso)'),
  primaria: LAW('D.Lgs. 59/2004, art. 6; DPR 89/2009, art. 4 (cinque anni)'),
  secondaria_primo_grado: LAW('D.Lgs. 59/2004, art. 9; DPR 89/2009, art. 5 (tre anni)'),
  secondaria_secondo_grado: LAW('DPR 87, 88 e 89/2010 (cinque anni: 2 + 2 + 1)'),
  cpia_alfabetizzazione: VERIFY('DPR 263/2012, art. 4, c. 1, lett. c (livelli A1 e A2)'),
  cpia_primo_livello: VERIFY('DPR 263/2012, art. 4, c. 1, lett. a (due periodi didattici)'),
  adulti_secondo_livello: VERIFY('DPR 263/2012, art. 4, c. 1, lett. b (tre periodi didattici)'),
};

const EVALUATION_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Indicazioni nazionali, DM 254/2012 (osservazione, nessuna valutazione)'),
  primaria: LAW('D.Lgs. 62/2017, art. 2, c. 1, come modificato dalla L. 150/2024; OM 3/2025'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, art. 2, c. 1 (voti in decimi)'),
  secondaria_secondo_grado: LAW('DPR 122/2009, art. 4 (voti in decimi)'),
  cpia_alfabetizzazione: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4 (livello QCER raggiunto)'),
  cpia_primo_livello: VERIFY('DPR 263/2012, art. 6; Linee guida CPIA, DI 12/3/2015, § 3.4'),
  adulti_secondo_livello: VERIFY('DPR 263/2012, art. 6; Linee guida CPIA, DI 12/3/2015, § 3.4'),
};

const BEHAVIOUR_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Indicazioni nazionali, DM 254/2012 (nessuna valutazione)'),
  primaria: LAW('D.Lgs. 62/2017, art. 2, c. 5 (giudizio sintetico)'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, art. 2, c. 5, come modificato dalla L. 150/2024'),
  secondaria_secondo_grado: LAW('DPR 122/2009, art. 7, come modificato dalla L. 150/2024'),
  cpia_alfabetizzazione: VERIFY('DPR 263/2012 (nessun voto di comportamento per gli adulti)'),
  cpia_primo_livello: VERIFY('DPR 263/2012 (nessun voto di comportamento per gli adulti)'),
  adulti_secondo_livello: VERIFY('DPR 263/2012 (nessun voto di comportamento per gli adulti)'),
};

const OUTCOME_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('D.Lgs. 59/2004, art. 2 (nessun esito: iscrizione alla primaria)'),
  primaria: LAW('D.Lgs. 62/2017, art. 3 (ammissione alla classe successiva e alla media)'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, artt. 6 e 8 (esame di Stato del primo ciclo)'),
  secondaria_secondo_grado: LAW('D.Lgs. 62/2017, artt. 12-13 (esame di Stato)'),
  cpia_alfabetizzazione: VERIFY('DPR 263/2012, art. 4, c. 1, lett. c (titolo di livello A2)'),
  cpia_primo_livello: VERIFY(
    'DPR 263/2012, art. 4 (primo periodo: esame del primo ciclo; secondo: certificazione)',
  ),
  adulti_secondo_livello: VERIFY('DPR 263/2012, art. 4, c. 1, lett. b (esame di Stato)'),
};

const CREDIT_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Nessun credito scolastico'),
  primaria: LAW('Nessun credito scolastico'),
  secondaria_primo_grado: LAW('Nessun credito scolastico'),
  secondaria_secondo_grado: LAW('D.Lgs. 62/2017, art. 15 (credito nel secondo biennio e nel 5º)'),
  cpia_alfabetizzazione: LAW('Nessun credito scolastico'),
  cpia_primo_livello: LAW('Nessun credito scolastico'),
  adulti_secondo_livello: VERIFY('D.Lgs. 62/2017, art. 15; OM annuale sugli esami (adulti)'),
};

const SUSPENSION_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Nessuna sospensione del giudizio'),
  primaria: LAW('Nessuna sospensione del giudizio'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, art. 6 (nessuna sospensione del giudizio)'),
  secondaria_secondo_grado: LAW('DPR 122/2009, art. 4, c. 6; OM 92/2007'),
  cpia_alfabetizzazione: VERIFY('DPR 263/2012 (nessuna sospensione del giudizio)'),
  cpia_primo_livello: VERIFY('DPR 263/2012 (nessuna sospensione del giudizio)'),
  adulti_secondo_livello: VERIFY('DPR 263/2012 (nessuna sospensione del giudizio)'),
};

/**
 * The most debt subjects is not in the law: OM 92/2007 leaves it to the collegio. The 3 of the
 * superiori is the usual choice (and the default of `schools`), to be checked with ORD-30.
 */
const DEBT_SUBJECTS_SOURCE: Record<SchoolLevel, RuleSource> = {
  ...SUSPENSION_SOURCE,
  secondaria_secondo_grado: VERIFY(
    'OM 92/2007 (il numero lo decide il collegio dei docenti; 3 è la scelta consueta)',
  ),
};

const ATTENDANCE_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Nessuna quota di frequenza'),
  primaria: LAW('D.Lgs. 62/2017, art. 3 (nessuna quota di frequenza)'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, art. 5, c. 1 (tre quarti del monte ore)'),
  secondaria_secondo_grado: LAW('DPR 122/2009, art. 14, c. 7 (tre quarti del monte ore)'),
  cpia_alfabetizzazione: VERIFY('Linee guida CPIA, DI 12/3/2015 (quota per il titolo A2)'),
  cpia_primo_livello: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4 (70% del percorso)'),
  adulti_secondo_livello: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4 (70% del percorso)'),
};

const CIVIC_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('L. 92/2019, art. 4 (sensibilizzazione, senza monte ore)'),
  primaria: LAW('L. 92/2019, art. 2, c. 3 (almeno 33 ore l’anno)'),
  secondaria_primo_grado: LAW('L. 92/2019, art. 2, c. 3 (almeno 33 ore l’anno)'),
  secondaria_secondo_grado: LAW('L. 92/2019, art. 2, c. 3 (almeno 33 ore l’anno)'),
  cpia_alfabetizzazione: VERIFY('L. 92/2019 (percorsi di alfabetizzazione)'),
  cpia_primo_livello: VERIFY('L. 92/2019, art. 2, c. 3 (istruzione degli adulti)'),
  adulti_secondo_livello: VERIFY('L. 92/2019, art. 2, c. 3 (istruzione degli adulti)'),
};

const ORIENTATION_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Linee guida per l’orientamento, DM 328/2022 (nessun modulo)'),
  primaria: LAW('Linee guida per l’orientamento, DM 328/2022 (nessun modulo)'),
  secondaria_primo_grado: LAW('Linee guida per l’orientamento, DM 328/2022, § 7.1 (30 ore)'),
  secondaria_secondo_grado: LAW(
    'Linee guida per l’orientamento, DM 328/2022, § 7.2 (30 ore, curricolari dal 3º anno)',
  ),
  cpia_alfabetizzazione: VERIFY('Linee guida per l’orientamento, DM 328/2022 (adulti)'),
  cpia_primo_livello: VERIFY('Linee guida per l’orientamento, DM 328/2022 (adulti)'),
  adulti_secondo_livello: VERIFY('Linee guida per l’orientamento, DM 328/2022 (adulti)'),
};

const COMPETENCES_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Nessuna certificazione delle competenze'),
  primaria: LAW('D.Lgs. 62/2017, art. 9; DM 14/2024 (fine della 5ª)'),
  secondaria_primo_grado: LAW('D.Lgs. 62/2017, art. 9; DM 14/2024 (fine della 3ª)'),
  secondaria_secondo_grado: LAW('DM 139/2007; DM 9/2010 (fine dell’obbligo, 2º anno)'),
  cpia_alfabetizzazione: VERIFY('DPR 263/2012 (nessuna certificazione, solo il titolo A2)'),
  cpia_primo_livello: VERIFY('DPR 263/2012, art. 4; DI 12/3/2015 (primo e secondo periodo)'),
  adulti_secondo_livello: VERIFY('DPR 263/2012 (nessuna certificazione)'),
};

/** CM 291/1992, § 8: at least one companion every fifteen students, for every level. */
const COMPANION_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: VERIFY('CM 291/1992, § 8 (uno ogni quindici; più basso per i piccoli)'),
  primaria: LAW('CM 291/1992, § 8 (almeno uno ogni quindici)'),
  secondaria_primo_grado: LAW('CM 291/1992, § 8 (almeno uno ogni quindici)'),
  secondaria_secondo_grado: LAW('CM 291/1992, § 8 (almeno uno ogni quindici)'),
  cpia_alfabetizzazione: VERIFY('CM 291/1992, § 8 (adulti)'),
  cpia_primo_livello: VERIFY('CM 291/1992, § 8 (adulti)'),
  adulti_secondo_livello: VERIFY('CM 291/1992, § 8 (adulti)'),
};

/**
 * Everyday tests (ORD-8): the law fixes the periodic and final evaluation, not the form of each
 * test, which teachers and the collegio decide (D.Lgs. 62/2017, art. 1; OM 3/2025 for the
 * primaria). What the family sees in between is the school's choice: to check with ORD-30.
 */
const DAILY_SOURCE: Record<SchoolLevel, RuleSource> = {
  infanzia: LAW('Indicazioni nazionali, DM 254/2012 (nessuna valutazione delle prove)'),
  primaria: VERIFY('OM 3/2025 (valutazione in itinere dei docenti); D.Lgs. 62/2017, art. 1'),
  secondaria_primo_grado: VERIFY('D.Lgs. 62/2017, art. 1 (criteri del collegio dei docenti)'),
  secondaria_secondo_grado: VERIFY('DPR 122/2009, art. 1 (criteri del collegio dei docenti)'),
  cpia_alfabetizzazione: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4'),
  cpia_primo_livello: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4'),
  adulti_secondo_livello: VERIFY('Linee guida CPIA, DI 12/3/2015, § 3.4'),
};

const FAMILY_DAILY_SOURCE: Record<SchoolLevel, RuleSource> = {
  ...DAILY_SOURCE,
  primaria: VERIFY(
    'OM 3/2025 (cosa vede la famiglia fra un periodo e l’altro: scelta della scuola)',
  ),
};

/** The norm of each value of each level (ORD-3, point 2): the screen shows it beside the value. */
export function schoolLevelRuleSources(
  schoolLevel: SchoolLevel,
): Readonly<Record<SourcedField, RuleSource>> {
  const l = schoolLevel;
  return {
    years: YEARS_SOURCE[l],
    finalYear: YEARS_SOURCE[l],
    evaluation: EVALUATION_SOURCE[l],
    judgementScale: EVALUATION_SOURCE[l],
    passMark: EVALUATION_SOURCE[l],
    behaviour: BEHAVIOUR_SOURCE[l],
    behaviourScale: BEHAVIOUR_SOURCE[l],
    finalOutcome: OUTCOME_SOURCE[l],
    creditYears: CREDIT_SOURCE[l],
    suspendedJudgement: SUSPENSION_SOURCE[l],
    maxDebtSubjects: DEBT_SUBJECTS_SOURCE[l],
    attendanceShare: ATTENDANCE_SOURCE[l],
    civicEducationHours: CIVIC_SOURCE[l],
    orientationHours: ORIENTATION_SOURCE[l],
    orientationCurricularYears: ORIENTATION_SOURCE[l],
    competenceCertificationYears: COMPETENCES_SOURCE[l],
    studentsPerCompanion: COMPANION_SOURCE[l],
    dailyEvaluation: DAILY_SOURCE[l],
    dailyJudgementScale: DAILY_SOURCE[l],
    familyDailyJudgements: FAMILY_DAILY_SOURCE[l],
  };
}

/** Whether a changeable value exists for the level: a judgement scale only with judgements, … */
export function appliesToLevel(rules: SchoolLevelRules, field: SchoolLevelChangeable): boolean {
  switch (field) {
    case 'judgementScale':
      return rules.evaluation === 'judgements';
    case 'behaviourScale':
      return rules.behaviour === 'judgement';
    case 'passMark':
      return rules.evaluation === 'tenths';
    case 'maxDebtSubjects':
      return rules.suspendedJudgement;
    case 'civicEducationHours':
      return rules.civicEducationHours !== null;
    case 'orientationHours':
      return rules.orientationHours !== null;
    case 'studentsPerCompanion':
      return true;
    case 'dailyEvaluation':
    case 'dailyJudgementScale':
    case 'familyDailyJudgements':
      return rules.evaluation !== 'none';
  }
}

/**
 * The rules of a level in a school: the law's, then the school-wide values of the `schools` row
 * where the level has that value, then what the school changed for the level. The one answer to
 * «the rules of this class» (with `classRulesOf` in the API, which reads the three).
 */
export function schoolLevelRules(
  schoolLevel: SchoolLevel,
  school: SchoolWideRules | null = null,
  overrides: SchoolLevelOverrides | null = null,
): SchoolLevelRules {
  const law = LEGAL_SCHOOL_LEVEL_RULES[schoolLevel];
  const rules: SchoolLevelRules = { ...law };
  const set = <K extends SchoolLevelChangeable>(
    field: K,
    value: SchoolLevelRules[K] | null | undefined,
  ) => {
    if (value !== null && value !== undefined && appliesToLevel(law, field)) rules[field] = value;
  };
  if (school) {
    set('passMark', school.passMark);
    set('maxDebtSubjects', school.maxDebtSubjects);
    set('civicEducationHours', school.civicEducationHours);
    set('orientationHours', school.orientationHours);
    set('studentsPerCompanion', school.studentsPerCompanion);
  }
  if (overrides) for (const field of SCHOOL_LEVEL_CHANGEABLE) set(field, overrides[field]);
  // The judgements of everyday tests: the school's own list, or the level's scale (so a primaria
  // that renames its judgements uses them every day too), or the six of the primaria.
  if (rules.dailyEvaluation !== 'judgements') rules.dailyJudgementScale = [];
  else if (!overrides?.dailyJudgementScale)
    rules.dailyJudgementScale =
      rules.evaluation === 'judgements' ? rules.judgementScale : PRIMARY_JUDGEMENTS;
  return rules;
}

/** Whether the year closes the level (the 5ª of the superiori, the 3ª of the media, …). */
export function isFinalYear(rules: SchoolLevelRules, year: number | null): boolean {
  return rules.finalYear !== null && year === rules.finalYear;
}

export type SchoolLevelOverridesCheck =
  | { ok: true; overrides: SchoolLevelOverrides }
  | {
      ok: false;
      reason: 'not_for_this_level' | 'below_legal_minimum' | 'invalid_scale';
      field: SchoolLevelChangeable;
    };

/**
 * What a school may change for a level: only values the level has (no pass mark for the
 * primaria, no debts for the media), hours not under the law's minimum, scales of at least two
 * distinct judgements. The scales come back trimmed.
 */
export function checkSchoolLevelOverrides(
  schoolLevel: SchoolLevel,
  overrides: SchoolLevelOverrides,
): SchoolLevelOverridesCheck {
  const law = LEGAL_SCHOOL_LEVEL_RULES[schoolLevel];
  const out: SchoolLevelOverrides = { ...overrides };
  for (const field of SCHOOL_LEVEL_CHANGEABLE) {
    const value = overrides[field];
    if (value === null || value === undefined) continue;
    if (!appliesToLevel(law, field)) return { ok: false, reason: 'not_for_this_level', field };
    if (field === 'dailyEvaluation' && value === 'none')
      return { ok: false, reason: 'not_for_this_level', field };
    // A list of judgements for everyday tests only where they are evaluated with judgements.
    if (
      field === 'dailyJudgementScale' &&
      (overrides.dailyEvaluation ?? law.dailyEvaluation) !== 'judgements'
    )
      return { ok: false, reason: 'not_for_this_level', field };
    if (
      field === 'judgementScale' ||
      field === 'behaviourScale' ||
      field === 'dailyJudgementScale'
    ) {
      const scale = checkJudgementScale(value as readonly string[]);
      if (!scale.ok) return { ok: false, reason: 'invalid_scale', field };
      out[field] = scale.scale;
    }
    if (field === 'civicEducationHours' || field === 'orientationHours') {
      const minimum = law[field];
      if (minimum !== null && (value as number) < minimum)
        return { ok: false, reason: 'below_legal_minimum', field };
    }
  }
  return { ok: true, overrides: out };
}
