import type { CorrectedPaper } from './correction';
import type { TestPaper } from './model';

/**
 * An invented test to try the tool: every kind of exercise, a formula, a hint for the
 * simplified version. No real school, class or student.
 */
export function samplePaper(): TestPaper {
  return {
    header: {
      title: 'Verifica di scienze: il moto e le forze',
      school: 'Istituto di prova «Galileo»',
      subject: 'Scienze',
      className: '2ª B',
      date: '',
      studentLines: true,
      notes: 'Tempo: 50 minuti. Puoi usare la calcolatrice.',
    },
    seed: 20261120,
    layout: { font: 'arial', sizePt: 13, lineSpacing: 1.5, wideSpacing: true, showPoints: true },
    sections: [
      {
        id: 's1',
        title: 'Le idee',
        instructions: 'Leggi con calma ogni domanda prima di rispondere.',
        exercises: [
          {
            id: 'e1',
            kind: 'choice',
            prompt: 'Qual è l’unità di misura della forza nel Sistema Internazionale?',
            points: 2,
            omitInSimplified: false,
            simplifiedHint: 'Porta il nome di uno scienziato inglese.',
            options: ['Il newton', 'Il joule', 'Il watt', 'Il chilogrammo'],
            correct: [0],
            lettersOnly: false,
          },
          {
            id: 'e2',
            kind: 'true_false',
            prompt: 'Segna V se l’affermazione è vera, F se è falsa.',
            points: 4,
            omitInSimplified: false,
            simplifiedHint: '',
            statements: [
              { id: 'i1', text: 'Un corpo fermo può avere delle forze applicate.', answer: true },
              { id: 'i2', text: 'La velocità si misura in metri.', answer: false },
              { id: 'i3', text: 'Il peso di un corpo cambia sulla Luna.', answer: true },
              { id: 'i4', text: 'L’attrito aiuta sempre il moto.', answer: false },
            ],
          },
          {
            id: 'e3',
            kind: 'fill',
            prompt: 'Completa le frasi.',
            points: 3,
            omitInSimplified: false,
            simplifiedHint: '',
            text: 'La velocità è il rapporto fra lo [[spazio]] percorso e il [[tempo]] impiegato. Si misura in [[metri al secondo|m/s]].',
            wordBank: false,
            distractors: ['massa'],
          },
          {
            id: 'e4',
            kind: 'match',
            prompt: 'Collega ogni grandezza al suo strumento di misura.',
            points: 3,
            omitInSimplified: false,
            simplifiedHint: '',
            pairs: [
              { id: 'i5', left: 'Forza', right: 'Dinamometro' },
              { id: 'i6', left: 'Tempo', right: 'Cronometro' },
              { id: 'i7', left: 'Massa', right: 'Bilancia' },
            ],
          },
          {
            id: 'e5',
            kind: 'order',
            prompt: 'Metti in ordine i passi dell’esperimento del piano inclinato (1 il primo).',
            points: 3,
            omitInSimplified: true,
            simplifiedHint: '',
            items: [
              { id: 'i8', text: 'Si sistema il piano inclinato' },
              { id: 'i9', text: 'Si lascia scendere la pallina' },
              { id: 'i10', text: 'Si misura il tempo' },
              { id: 'i11', text: 'Si calcola la velocità' },
            ],
          },
        ],
      },
      {
        id: 's2',
        title: 'I calcoli',
        instructions: 'Scrivi la formula, poi i passaggi e il risultato con l’unità di misura.',
        exercises: [
          {
            id: 'e6',
            kind: 'formula',
            prompt:
              'Un ciclista percorre 300 m in 60 s. Calcola la sua velocità media con la formula:',
            points: 3,
            omitInSimplified: false,
            simplifiedHint: 'Dividi lo spazio per il tempo.',
            expression: 'v = \\frac{s}{t}',
            solution: 'v = \\frac{300\\,m}{60\\,s} = 5\\,m/s',
            lines: 4,
            space: 'grid',
          },
          {
            id: 'e7',
            kind: 'open',
            prompt: 'Spiega con un esempio della vita di tutti i giorni che cos’è l’attrito.',
            points: 4,
            omitInSimplified: false,
            simplifiedHint: 'Pensa a quando freni in bicicletta.',
            lines: 5,
            space: 'lines',
            expected:
              'Una forza che si oppone al moto fra due superfici a contatto; un esempio pertinente.',
          },
        ],
      },
    ],
  };
}

/** Three invented papers already corrected in part, to see «Correggi» at work. */
export function sampleCorrections(): CorrectedPaper[] {
  return [
    {
      id: 'p1',
      number: 1,
      row: 'A',
      simplified: false,
      answers: {
        e1: { kind: 'choice', chosen: [0] },
        e2: { kind: 'true_false', chosen: { i1: true, i2: false, i3: true, i4: true } },
        e3: { kind: 'fill', written: ['spazio', 'tempo', 'm/s'] },
        e4: { kind: 'match', chosen: { i5: 'i5', i6: 'i6', i7: 'i7' } },
        e5: { kind: 'order', positions: { i8: 1, i9: 2, i10: 3, i11: 4 } },
      },
      manualPoints: { e6: 3, e7: 3 },
    },
    {
      id: 'p2',
      number: 2,
      row: 'B',
      simplified: false,
      answers: {
        e1: { kind: 'choice', chosen: [] },
        e2: { kind: 'true_false', chosen: { i1: false, i2: false, i3: true, i4: false } },
        e3: { kind: 'fill', written: ['strada', 'tempo', ''] },
        e4: { kind: 'match', chosen: { i5: 'i5', i6: 'i7', i7: 'i6' } },
        e5: { kind: 'order', positions: { i8: 1, i9: 3, i10: 2, i11: 4 } },
      },
      manualPoints: { e6: 1.5, e7: 2 },
    },
    {
      id: 'p3',
      number: 3,
      row: 'A',
      simplified: true,
      answers: {
        e1: { kind: 'choice', chosen: [0] },
        e2: { kind: 'true_false', chosen: { i1: true, i2: false, i3: false, i4: false } },
        e3: { kind: 'fill', written: ['spazio', 'tempo', 'metri al secondo'] },
      },
      manualPoints: { e6: 3 },
    },
  ];
}
