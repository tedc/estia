import { fillText, textValue, topicsByMonth } from './document-sources';
import type { DocumentKind, DocumentStatus } from './vocabulary';

/**
 * Teacher and class-council documents, in versions: written as a draft, submitted, approved. A
 * submitted document goes back to draft if the approver returns it; an approved one is final.
 * A draft or a submitted document handed in by mistake is cancelled with a reason (DOC-3): it
 * stays, marked cancelled, and takes nothing more. An approved one is never cancelled.
 */

export type DocumentAction = 'edit' | 'submit' | 'approve' | 'return' | 'cancel';

export type TransitionResult =
  | { ok: true; status: DocumentStatus }
  | {
      ok: false;
      reason: 'document_approved' | 'document_cancelled' | 'not_submitted' | 'not_a_draft';
    };

export function documentTransition(
  status: DocumentStatus,
  action: DocumentAction,
  cancelled = false,
): TransitionResult {
  if (cancelled) return { ok: false, reason: 'document_cancelled' };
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
    case 'cancel':
      return { ok: true, status };
  }
}

/**
 * The kind is for one teaching post (class × subject), for a whole class, or, for `custom`, for
 * the object of the scope of its template (DOC-3).
 */
export function documentScope(kind: DocumentKind): 'teaching' | 'class' | 'template' {
  if (kind === 'custom') return 'template';
  return kind === 'may_15_document' ? 'class' : 'teaching';
}

/** The text of the draft of the programme taught: the topics of the signed lessons by month. */
export const TAUGHT_PROGRAMME_TEXT =
  'Programma svolto di {teaching.subject}, classe {class.name}, anno scolastico {school.year}.\n\n{teaching.topics}';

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
  return fillText(TAUGHT_PROGRAMME_TEXT, {
    'teaching.subject': textValue(input.subjectName),
    'class.name': textValue(input.className),
    'school.year': textValue(input.schoolYear),
    'teaching.topics': topicsByMonth(input.lessons),
  }).trimEnd();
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
