/**
 * Certification of competences at the end of the compulsory education (fine del biennio): a
 * level for each cultural axis. The model is data, not code: the default is the one of DM 9/2010
 * as understood here, to be verified (docs/decisions.md); a school can define another.
 */

export interface CompetenceModel {
  axes: readonly { key: string; title: string; competences: readonly string[] }[];
  levels: readonly { key: string; label: string }[];
  /** The level meaning «not reached»: it needs a motivation. */
  notReachedLevel: string;
  /** The years of course at the end of which it is issued. */
  levelsOfCourse: readonly number[];
}

export const DM_9_2010_MODEL: CompetenceModel = {
  axes: [
    {
      key: 'languages',
      title: 'Asse dei linguaggi',
      competences: [
        'Lingua italiana: padroneggiare gli strumenti espressivi e argomentativi per la comunicazione verbale',
        'Lingua italiana: leggere, comprendere e interpretare testi scritti di vario tipo',
        'Lingua italiana: produrre testi di vario tipo in relazione ai differenti scopi comunicativi',
        'Lingua straniera: utilizzare la lingua per i principali scopi comunicativi e operativi',
        'Altri linguaggi: utilizzare gli strumenti fondamentali per una fruizione consapevole del patrimonio artistico e letterario',
        'Altri linguaggi: utilizzare e produrre testi multimediali',
      ],
    },
    {
      key: 'mathematics',
      title: 'Asse matematico',
      competences: [
        'Utilizzare le tecniche e le procedure del calcolo aritmetico ed algebrico',
        'Confrontare ed analizzare figure geometriche',
        'Individuare le strategie appropriate per la soluzione di problemi',
        'Analizzare dati e interpretarli sviluppando deduzioni e ragionamenti',
      ],
    },
    {
      key: 'science_technology',
      title: 'Asse scientifico-tecnologico',
      competences: [
        'Osservare, descrivere ed analizzare fenomeni appartenenti alla realtà naturale e artificiale',
        'Analizzare qualitativamente e quantitativamente fenomeni legati alle trasformazioni di energia',
        'Essere consapevole delle potenzialità e dei limiti delle tecnologie',
      ],
    },
    {
      key: 'history_society',
      title: 'Asse storico-sociale',
      competences: [
        'Comprendere il cambiamento e la diversità dei tempi storici',
        'Collocare l’esperienza personale in un sistema di regole fondato sul reciproco riconoscimento dei diritti',
        'Riconoscere le caratteristiche essenziali del sistema socio economico',
      ],
    },
  ],
  levels: [
    { key: 'not_reached', label: 'Livello base non raggiunto' },
    { key: 'basic', label: 'Livello base' },
    { key: 'intermediate', label: 'Livello intermedio' },
    { key: 'advanced', label: 'Livello avanzato' },
  ],
  notReachedLevel: 'not_reached',
  levelsOfCourse: [2],
};

export type ModelCheck = { ok: true } | { ok: false; reason: 'model_invalid'; problem: string };

/** A model is usable: axes with competences, distinct keys, the «not reached» level among levels. */
export function checkCompetenceModel(model: CompetenceModel): ModelCheck {
  const bad = (problem: string): ModelCheck => ({ ok: false, reason: 'model_invalid', problem });
  if (model.axes.length === 0) return bad('no axes');
  if (new Set(model.axes.map((a) => a.key)).size !== model.axes.length)
    return bad('axis keys repeated');
  if (model.axes.some((a) => a.competences.length === 0)) return bad('axis without competences');
  if (model.levels.length < 2) return bad('fewer than two levels');
  if (new Set(model.levels.map((l) => l.key)).size !== model.levels.length)
    return bad('level keys repeated');
  if (!model.levels.some((l) => l.key === model.notReachedLevel))
    return bad('not-reached level missing');
  if (model.levelsOfCourse.length === 0) return bad('no year of course');
  return { ok: true };
}

export type CertificateCheck =
  | { ok: true }
  | {
      ok: false;
      reason: 'wrong_year_of_course' | 'axis_missing' | 'unknown_level' | 'motivation_required';
    };

/** Every axis has a level of the model; «not reached» has its motivation. */
export function checkCertificate(
  model: CompetenceModel,
  input: {
    levelOfCourse: number;
    levels: Readonly<Record<string, string>>;
    motivations: Readonly<Record<string, string>>;
  },
): CertificateCheck {
  if (!model.levelsOfCourse.includes(input.levelOfCourse))
    return { ok: false, reason: 'wrong_year_of_course' };
  for (const axis of model.axes) {
    const level = input.levels[axis.key];
    if (level === undefined) return { ok: false, reason: 'axis_missing' };
    if (!model.levels.some((l) => l.key === level)) return { ok: false, reason: 'unknown_level' };
    if (level === model.notReachedLevel && !input.motivations[axis.key]?.trim())
      return { ok: false, reason: 'motivation_required' };
  }
  if (Object.keys(input.levels).some((k) => !model.axes.some((a) => a.key === k)))
    return { ok: false, reason: 'axis_missing' };
  return { ok: true };
}
