/**
 * The words of the tool for the values of the engine: the same the register shows
 * (`apps/web/src/lib/format.ts`), here because a tool lives alone. A value the tool does not know
 * (a newer register) is shown as it comes.
 */

/** Why a teacher is proposed (`coverReasons`). */
export const REASON_LABELS: Record<string, string> = {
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

export const reasonLabel = (reason: string) => REASON_LABELS[reason] ?? reason;

/** The criteria a school orders (`COVER_CRITERIA`). */
export const CRITERION_LABELS: Record<string, { label: string; hint: string }> = {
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
    hint: 'Prima le ore a disposizione, nell’ordine dei tipi della scuola',
  },
  freed: {
    label: 'Ora liberata',
    hint: 'Prima chi è libero perché la sua classe è fuori',
  },
  owes_hours: { label: 'Ore da recuperare', hint: 'Prima chi deve recuperare più minuti' },
  at_school: { label: 'Già a scuola', hint: 'Prima chi è a scuola prima o subito dopo l’ora' },
  fewest_substitutions: {
    label: 'Meno supplenze nel mese',
    hint: 'Prima chi ne ha fatte meno questo mese, per dividere il carico',
  },
};

/** «a Laura Testa», «ad Alberto Mancini»: the preposition before a name. */
export const toWhom = (name: string) => (/^[aA]/.test(name) ? `ad ${name}` : `a ${name}`);
