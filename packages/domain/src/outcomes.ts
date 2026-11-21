import {
  checkPlaceholders,
  fillText,
  listValue,
  type SourceValue,
  textValue,
} from './document-sources';
import type { DeferredOutcome, FinalOutcome } from './vocabulary';

/**
 * Outcomes of the final scrutinio (DPR 122/2009, art. 4, c. 5-6; O.M. 92/2007 for the suspended
 * judgement; D.Lgs. 62/2017, art. 13, for the admission to the State exam; L. 150/2024 for the
 * behaviour grade). The class council decides: these rules propose an outcome and refuse
 * decisions that contradict the grades, never decide in its place.
 */

export interface OutcomeRules {
  /**
   * The most subjects with an insufficient grade for which the council may suspend the
   * judgement instead of not admitting: a criterion of the collegio docenti, not of the law.
   */
  maxDebtSubjects: number;
  /** Below this a grade is insufficient. */
  passMark: number;
  /**
   * With this behaviour grade the judgement is suspended (an essay on active citizenship),
   * below it the student is not admitted (L. 150/2024).
   */
  suspendedBehaviourGrade: number;
}

export const DEFAULT_OUTCOME_RULES: OutcomeRules = {
  maxDebtSubjects: 3,
  passMark: 6,
  suspendedBehaviourGrade: 6,
};

export interface OutcomeInput {
  /** Year of course, 1–5: the fifth ends with the admission to the State exam. */
  level: number;
  grades: readonly { subjectId: string; grade: number }[];
  behaviourGrade: number;
  /** Attendance validity (derogations already counted): `false` only when over the limit. */
  yearValid: boolean;
}

export interface OutcomeProposal {
  outcome: FinalOutcome;
  /** Subjects with an insufficient grade: the debts (carenze) of a suspended judgement. */
  insufficientSubjectIds: string[];
}

/** The outcome the grades point to; the council confirms or decides otherwise with a reason. */
export function proposeOutcome(
  input: OutcomeInput,
  rules: OutcomeRules = DEFAULT_OUTCOME_RULES,
): OutcomeProposal {
  const insufficientSubjectIds = input.grades
    .filter((g) => g.grade < rules.passMark)
    .map((g) => g.subjectId);
  if (!input.yearValid) return { outcome: 'year_not_valid', insufficientSubjectIds };
  if (input.behaviourGrade < rules.suspendedBehaviourGrade)
    return { outcome: 'not_admitted', insufficientSubjectIds };
  if (input.level === 5)
    return {
      outcome: insufficientSubjectIds.length === 0 ? 'admitted' : 'not_admitted',
      insufficientSubjectIds,
    };
  if (insufficientSubjectIds.length > rules.maxDebtSubjects)
    return { outcome: 'not_admitted', insufficientSubjectIds };
  if (insufficientSubjectIds.length > 0 || input.behaviourGrade === rules.suspendedBehaviourGrade)
    return { outcome: 'suspended_judgement', insufficientSubjectIds };
  return { outcome: 'admitted', insufficientSubjectIds };
}

export interface OutcomeDecision {
  outcome: FinalOutcome;
  motivation: string | null;
  debtSubjectIds: readonly string[];
}

export type OutcomeCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'year_not_valid_required'
        | 'year_valid'
        | 'motivation_required'
        | 'no_suspension_in_final_year'
        | 'debts_required'
        | 'debts_not_allowed'
        | 'debt_not_insufficient'
        | 'insufficient_grades'
        | 'behaviour_insufficient';
    };

/**
 * A decision the grades allow. Non-admission always has a motivation; in the fifth year the
 * council may admit with an insufficiency, with a motivation (D.Lgs. 62/2017, art. 13, c. 2). A
 * suspended judgement lists its debts, each an insufficient subject, unless it comes from the
 * behaviour grade alone. A year not valid is decided only on the attendance.
 */
export function checkOutcome(
  input: OutcomeInput,
  decision: OutcomeDecision,
  rules: OutcomeRules = DEFAULT_OUTCOME_RULES,
): OutcomeCheck {
  const insufficient = new Set(
    input.grades.filter((g) => g.grade < rules.passMark).map((g) => g.subjectId),
  );
  const motivated = decision.motivation !== null && decision.motivation.trim().length > 0;
  if (!input.yearValid && decision.outcome !== 'year_not_valid')
    return { ok: false, reason: 'year_not_valid_required' };
  if (input.yearValid && decision.outcome === 'year_not_valid')
    return { ok: false, reason: 'year_valid' };
  if (decision.outcome !== 'suspended_judgement' && decision.debtSubjectIds.length > 0)
    return { ok: false, reason: 'debts_not_allowed' };
  switch (decision.outcome) {
    case 'year_not_valid':
      return { ok: true };
    case 'not_admitted':
      return motivated ? { ok: true } : { ok: false, reason: 'motivation_required' };
    case 'admitted':
      if (input.behaviourGrade <= rules.suspendedBehaviourGrade && input.level < 5)
        return { ok: false, reason: 'behaviour_insufficient' };
      if (input.behaviourGrade < rules.suspendedBehaviourGrade)
        return { ok: false, reason: 'behaviour_insufficient' };
      if (insufficient.size > 0) {
        if (input.level < 5) return { ok: false, reason: 'insufficient_grades' };
        if (!motivated) return { ok: false, reason: 'motivation_required' };
      }
      return { ok: true };
    case 'suspended_judgement': {
      if (input.level === 5) return { ok: false, reason: 'no_suspension_in_final_year' };
      if (input.behaviourGrade < rules.suspendedBehaviourGrade)
        return { ok: false, reason: 'behaviour_insufficient' };
      if (decision.debtSubjectIds.some((s) => !insufficient.has(s)))
        return { ok: false, reason: 'debt_not_insufficient' };
      const fromBehaviour = input.behaviourGrade === rules.suspendedBehaviourGrade;
      if (decision.debtSubjectIds.length === 0 && !fromBehaviour)
        return { ok: false, reason: 'debts_required' };
      if (decision.debtSubjectIds.length < insufficient.size)
        return { ok: false, reason: 'debts_required' };
      return { ok: true };
    }
  }
}

export interface DeferredDecisionInput {
  /** The recovery result of each debt: `null` = not yet recorded. */
  recoveryGrades: readonly (number | null)[];
  outcome: DeferredOutcome;
  motivation: string | null;
  /**
   * Suspended for behaviour 6 (L. 150/2024): the grade of the elaborato di cittadinanza attiva,
   * `null` = not yet evaluated. Omitted when not required.
   */
  essayGrade?: number | null;
}

export type DeferredCheck =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'recovery_missing'
        | 'essay_missing'
        | 'essay_insufficient'
        | 'motivation_required'
        | 'insufficient_grades';
    };

/** Whether the September outcome needs the elaborato di cittadinanza: behaviour 6, suspended. */
export function needsCitizenshipEssay(
  behaviourGrade: number | null,
  rules: OutcomeRules = DEFAULT_OUTCOME_RULES,
): boolean {
  return behaviourGrade === rules.suspendedBehaviourGrade;
}

/**
 * Completing the scrutinio after the recovery tests: every debt has its result; admission
 * needs every debt recovered (the council's grade), non-admission a motivation.
 */
export function checkDeferredOutcome(
  input: DeferredDecisionInput,
  passMark: number = DEFAULT_OUTCOME_RULES.passMark,
): DeferredCheck {
  if (input.recoveryGrades.some((g) => g === null))
    return { ok: false, reason: 'recovery_missing' };
  if (input.essayGrade === null) return { ok: false, reason: 'essay_missing' };
  if (input.outcome === 'not_admitted')
    return input.motivation?.trim() ? { ok: true } : { ok: false, reason: 'motivation_required' };
  if (input.recoveryGrades.some((g) => (g as number) < passMark))
    return { ok: false, reason: 'insufficient_grades' };
  if (input.essayGrade !== undefined && (input.essayGrade as number) < passMark)
    return { ok: false, reason: 'essay_insufficient' };
  return { ok: true };
}

export interface MinutesFacts {
  className: string;
  schoolYear: string;
  periodName: string;
  date: string;
  students: readonly { name: string; outcome: FinalOutcome | null; debts: readonly string[] }[];
}

/**
 * The words of the draft for each outcome, for a student still to decide (`undecided`) and before
 * the list of debts (`debts`). The outcomes are of the law; how the minutes name them is the
 * school's document, so the school words them its own way.
 */
export type MinutesLabels = Record<FinalOutcome | 'undecided' | 'debts', string>;

/** The register's suggested words, until the school chooses its own. */
export const DEFAULT_MINUTES_LABELS: MinutesLabels = {
  admitted: 'ammesso/a',
  not_admitted: 'non ammesso/a',
  suspended_judgement: 'giudizio sospeso',
  year_not_valid: 'anno non valido (frequenza)',
  undecided: 'da deliberare',
  debts: 'carenze',
};

/** The placeholders a template of the minutes may use; `{students}` is the list of outcomes. */
export const MINUTES_PLACEHOLDERS = [
  'className',
  'schoolYear',
  'periodName',
  'date',
  'students',
] as const;
export type MinutesPlaceholder = (typeof MINUTES_PLACEHOLDERS)[number];

/** The register's suggested template: the text of the draft before the school chose its own. */
export const DEFAULT_MINUTES_TEMPLATE = [
  'Scrutinio {periodName}, classe {className}, anno scolastico {schoolYear}.',
  'Data: {date}.',
  '',
  'Esiti:',
  '{students}',
].join('\n');

/** The codes of the catalog (DOC-2) the placeholders of the minutes stand for. */
export const MINUTES_SOURCES: Record<MinutesPlaceholder, string> = {
  className: 'class.name',
  schoolYear: 'school.year',
  periodName: 'class.scrutiny_period',
  date: 'class.scrutiny_date',
  students: 'class.scrutiny_outcomes',
};

export type MinutesTemplateCheck =
  | { ok: true }
  | { ok: false; reason: 'unknown_placeholder'; placeholder: string }
  | { ok: false; reason: 'students_required' };

/**
 * A template the draft can fill: only known placeholders (a typo would stay in the text), and the
 * list of the outcomes somewhere, since the minutes of a scrutinio are first of all its outcomes.
 */
export function checkMinutesTemplate(template: string): MinutesTemplateCheck {
  const placeholders = checkPlaceholders(template, MINUTES_PLACEHOLDERS);
  if (!placeholders.ok)
    return { ok: false, reason: 'unknown_placeholder', placeholder: placeholders.placeholder };
  if (!template.includes('{students}')) return { ok: false, reason: 'students_required' };
  return { ok: true };
}

/**
 * A first draft of the minutes (verbale) from the data of the scrutinio, in the school's template
 * and words: the council edits and approves it. Only facts the register holds, no legal formulas
 * invented. The placeholders are filled in one pass, so a name with braces stays as it is.
 */
export function scrutinyMinutesDraft(
  facts: MinutesFacts,
  template: string,
  labels: MinutesLabels,
): string {
  return fillText(
    template,
    {
      'class.name': textValue(facts.className),
      'school.year': textValue(facts.schoolYear),
      'class.scrutiny_period': textValue(facts.periodName),
      // Already written the way the minutes print it.
      'class.scrutiny_date': textValue(facts.date),
      'class.scrutiny_outcomes': scrutinyOutcomes(facts.students, labels),
    },
    { aliases: MINUTES_SOURCES },
  );
}

/** The outcomes of a scrutiny as a list, in the school's words: `class.scrutiny_outcomes`. */
export function scrutinyOutcomes(
  students: MinutesFacts['students'],
  labels: MinutesLabels,
): SourceValue {
  return listValue(
    students.map((s) => {
      const outcome = s.outcome ? labels[s.outcome] : labels.undecided;
      const debts = s.debts.length ? ` (${labels.debts}: ${s.debts.join(', ')})` : '';
      return `${s.name}: ${outcome}${debts}`;
    }),
  );
}
