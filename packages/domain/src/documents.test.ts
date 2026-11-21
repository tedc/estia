import { describe, expect, it } from 'vitest';
import {
  documentScope,
  documentTransition,
  may15Template,
  taughtProgrammeDraft,
} from './documents';

describe('documentTransition', () => {
  it('goes draft → submitted → approved, or back to draft, and stops at approved', () => {
    expect(documentTransition('draft', 'edit')).toEqual({ ok: true, status: 'draft' });
    expect(documentTransition('draft', 'submit')).toEqual({ ok: true, status: 'submitted' });
    expect(documentTransition('submitted', 'edit')).toMatchObject({ reason: 'not_a_draft' });
    expect(documentTransition('submitted', 'return')).toEqual({ ok: true, status: 'draft' });
    expect(documentTransition('submitted', 'approve')).toEqual({ ok: true, status: 'approved' });
    expect(documentTransition('draft', 'approve')).toMatchObject({ reason: 'not_submitted' });
    expect(documentTransition('approved', 'edit')).toMatchObject({ reason: 'document_approved' });
  });
  it('knows the scope of each kind', () => {
    expect(documentScope('work_plan')).toBe('teaching');
    expect(documentScope('may_15_document')).toBe('class');
    expect(documentScope('custom')).toBe('template');
  });
});

describe('taughtProgrammeDraft', () => {
  it('lists the topics month by month, once', () => {
    const text = taughtProgrammeDraft({
      subjectName: 'Storia dell’arte',
      className: '4ª B',
      schoolYear: '2026/27',
      lessons: [
        { date: '2026-10-19', topic: 'Il Romanico' },
        { date: '2026-09-21', topic: 'Introduzione al corso' },
        { date: '2026-10-20', topic: 'il romanico' },
        { date: '2026-10-22', topic: '  ' },
        { date: '2026-10-23', topic: 'Il Gotico' },
      ],
    });
    expect(text.split('\n')).toEqual([
      'Programma svolto di Storia dell’arte, classe 4ª B, anno scolastico 2026/27.',
      '',
      'Settembre 2026',
      '- Introduzione al corso',
      '',
      'Ottobre 2026',
      '- Il Romanico',
      '- Il Gotico',
    ]);
  });
  it('gives the 15 May template its headings', () => {
    expect(may15Template('5ª A', '2026/27')).toContain('Obiettivi raggiunti');
  });
});
