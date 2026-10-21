import type { DocumentKind, DocumentStatus } from './vocabulary';

/**
 * Teacher and class-council documents, in versions: written as a draft, submitted, approved. A
 * submitted document goes back to draft if the approver returns it; an approved one is final.
 */

export type DocumentAction = 'edit' | 'submit' | 'approve' | 'return';

export type TransitionResult =
  | { ok: true; status: DocumentStatus }
  | { ok: false; reason: 'document_approved' | 'not_submitted' | 'not_a_draft' };

export function documentTransition(
  status: DocumentStatus,
  action: DocumentAction,
): TransitionResult {
  if (status === 'approved') return { ok: false, reason: 'document_approved' };
  switch (action) {
    case 'edit':
      return status === 'draft' ? { ok: true, status } : { ok: false, reason: 'not_a_draft' };
    case 'submit':
      return status === 'draft'
        ? { ok: true, status: 'submitted' }
        : { ok: false, reason: 'not_a_draft' };
    case 'approve':
      return status === 'submitted'
        ? { ok: true, status: 'approved' }
        : { ok: false, reason: 'not_submitted' };
    case 'return':
      return status === 'submitted'
        ? { ok: true, status: 'draft' }
        : { ok: false, reason: 'not_submitted' };
  }
}

/** The kind is for one teaching post (class × subject) or for a whole class. */
export function documentScope(kind: DocumentKind): 'teaching' | 'class' {
  return kind === 'may_15_document' ? 'class' : 'teaching';
}

const MONTHS = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
];

/**
 * A first draft of the programme taught, from the topics of the signed lessons, month by month,
 * without repeating a topic. The teacher edits it before submitting.
 */
export function taughtProgrammeDraft(input: {
  subjectName: string;
  className: string;
  schoolYear: string;
  lessons: readonly { date: string; topic: string }[];
}): string {
  const lines = [
    `Programma svolto di ${input.subjectName}, classe ${input.className}, anno scolastico ${input.schoolYear}.`,
  ];
  const sorted = [...input.lessons].sort((a, b) => a.date.localeCompare(b.date));
  let month = '';
  const seen = new Set<string>();
  for (const lesson of sorted) {
    const topic = lesson.topic.trim();
    if (topic === '' || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    const label = `${MONTHS[Number(lesson.date.slice(5, 7)) - 1]} ${lesson.date.slice(0, 4)}`;
    if (label !== month) {
      month = label;
      lines.push('', `${label[0]?.toUpperCase()}${label.slice(1)}`);
    }
    lines.push(`- ${topic}`);
  }
  return lines.join('\n');
}

/**
 * The headings of the document of 15 May, as the yearly order on the State exam lists its
 * contents (to be verified against the order of the year): the council fills them in.
 */
export const MAY_15_SECTIONS = [
  'Presentazione della classe',
  'Contenuti, metodi, mezzi, spazi e tempi del percorso formativo',
  'Criteri e strumenti di valutazione',
  'Obiettivi raggiunti',
  'Percorsi per le competenze trasversali e l’orientamento (PCTO)',
  'Educazione civica',
  'Attività e progetti',
] as const;

export function may15Template(className: string, schoolYear: string): string {
  return [
    `Documento del consiglio di classe, classe ${className}, anno scolastico ${schoolYear}.`,
    ...MAY_15_SECTIONS.flatMap((title) => ['', title, '']),
  ].join('\n');
}
