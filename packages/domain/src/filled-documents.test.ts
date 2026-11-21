import { describe, expect, it } from 'vitest';
import type { TemplateDefinition } from './document-templates';
import { documentTransition } from './documents';
import {
  checkDocumentValues,
  type DocumentRelation,
  documentText,
  documentValuesOf,
  filledDocumentRights,
  isRecipient,
  OFFICE_FILLER_ROLES,
} from './filled-documents';

const definition: TemplateDefinition = {
  sections: [
    {
      key: 'quadro',
      title: 'Quadro della classe',
      fields: [
        { key: 'studenti', label: 'Studenti', type: 'number', required: true },
        { key: 'profilo', label: 'Profilo', type: 'long_text', required: true },
        {
          key: 'livello',
          label: 'Livello',
          type: 'choice',
          required: false,
          options: ['Alto', 'Medio'],
        },
      ],
    },
    {
      key: 'attivita',
      title: 'Attività',
      fields: [
        { key: 'giorno', label: 'Giorno', type: 'date', required: false },
        {
          key: 'mezzi',
          label: 'Mezzi',
          type: 'multi_choice',
          required: false,
          options: ['LIM', 'Lab'],
        },
        {
          key: 'ore',
          label: 'Ore',
          type: 'table',
          required: false,
          columns: [
            { key: 'materia', label: 'Materia' },
            { key: 'ore', label: 'Ore' },
          ],
        },
        { key: 'firma', label: 'Firma', type: 'signature', required: true },
        { key: 'scansione', label: 'Scansione', type: 'attachment', required: false },
      ],
    },
  ],
};

describe('checkDocumentValues', () => {
  it('takes values of the fields, each of its type', () => {
    expect(
      checkDocumentValues(definition, {
        studenti: 22,
        profilo: 'Classe attenta.',
        livello: 'Alto',
        giorno: '2027-03-10',
        mezzi: ['LIM'],
        ore: [{ materia: 'Storia', ore: '33' }],
        scansione: 'att_01ABC',
      }),
    ).toEqual({ ok: true });
  });

  it('refuses unknown fields, wrong types, options and columns, with the path', () => {
    const check = checkDocumentValues(definition, {
      altro: 'x',
      studenti: '22',
      livello: 'Basso',
      giorno: '2027-02-30',
      mezzi: ['LIM', 'LIM'],
      ore: [{ materia: 'Storia', minuti: '10' }],
      firma: 'Rossi',
      scansione: 'file.pdf',
    });
    expect(check.ok ? [] : check.problems).toEqual([
      { code: 'field_unknown', path: 'values.altro' },
      { code: 'value_type', path: 'values.studenti' },
      { code: 'option_unknown', path: 'values.livello' },
      { code: 'date_invalid', path: 'values.giorno' },
      { code: 'value_type', path: 'values.mezzi' },
      { code: 'column_unknown', path: 'values.ore[0].minuti' },
      { code: 'value_type', path: 'values.firma' },
      { code: 'attachment_invalid', path: 'values.scansione' },
    ]);
  });

  it('asks the required fields only to hand it in, never the signature', () => {
    expect(checkDocumentValues(definition, { profilo: '  ' })).toEqual({ ok: true });
    const check = checkDocumentValues(definition, { profilo: '  ' }, { complete: true });
    expect(check.ok ? [] : check.problems).toEqual([
      { code: 'required_missing', path: 'values.studenti' },
      { code: 'required_missing', path: 'values.profilo' },
    ]);
  });
});

describe('documentText and documentValuesOf', () => {
  it('writes the document section by section, empty fields as a dash', () => {
    const text = documentText('Relazione', definition, {
      studenti: 22.5,
      profilo: 'Classe attenta.',
      giorno: '2027-03-10',
      mezzi: ['LIM', 'Lab'],
      ore: [{ materia: 'Storia', ore: '33' }],
    });
    expect(text).toBe(
      [
        'Relazione',
        '',
        'Quadro della classe',
        'Studenti: 22,5',
        'Profilo:\nClasse attenta.',
        'Livello: —',
        '',
        'Attività',
        'Giorno: 10/03/2027',
        'Mezzi: LIM, Lab',
        'Ore:\nMateria | Ore\nStoria | 33',
        'Firma: (firma)',
        'Scansione: —',
      ].join('\n'),
    );
  });

  it('keeps only the fields of the definition, in its order', () => {
    expect(Object.keys(documentValuesOf(definition, { mezzi: [], studenti: 3, x: 'y' }))).toEqual([
      'studenti',
      'mezzi',
    ]);
  });
});

describe('filledDocumentRights', () => {
  const rights = (
    relations: DocumentRelation[],
    visibility: 'author_and_recipients' | 'class_council' | 'families' = 'author_and_recipients',
    status: 'draft' | 'approved' = 'draft',
  ) =>
    filledDocumentRights(
      { filledBy: ['class_coordinator'], visibility },
      new Set(relations),
      status,
    );

  it('lets who fills write, the presidenza decide, recipients and author read', () => {
    expect(rights(['class_coordinator'])).toEqual({
      read: true,
      write: true,
      decide: false,
      cancel: true,
    });
    expect(rights(['presidenza'])).toEqual({
      read: true,
      write: false,
      decide: true,
      cancel: true,
    });
    expect(rights(['recipient']).read).toBe(true);
    expect(rights(['author'])).toMatchObject({ read: true, write: false, cancel: false });
    expect(rights(['class_teacher']).read).toBe(false);
    expect(rights(['class_council']).write).toBe(false);
  });

  it('opens to the class council and, once approved, to the families when the template says so', () => {
    expect(rights(['class_teacher'], 'class_council').read).toBe(true);
    expect(rights(['family'], 'class_council', 'approved').read).toBe(false);
    expect(rights(['family'], 'families', 'draft').read).toBe(false);
    expect(rights(['family'], 'families', 'approved').read).toBe(true);
  });

  it('finds recipients by office or role; the office filler is not the presidenza', () => {
    expect(isRecipient([{ kind: 'office', office: 'students_office' }], ['secretary'])).toBe(true);
    expect(isRecipient([{ kind: 'office', office: 'dsga' }], ['secretary'])).toBe(false);
    expect(
      isRecipient([{ kind: 'role', role: 'pcto_referent' }], ['teacher', 'pcto_referent']),
    ).toBe(true);
    expect(OFFICE_FILLER_ROLES).toContain('admin_assistant_students');
    expect(OFFICE_FILLER_ROLES).not.toContain('principal');
  });
});

describe('documentTransition: cancelling', () => {
  it('cancels a draft or a submitted document, never an approved or cancelled one', () => {
    expect(documentTransition('draft', 'cancel')).toEqual({ ok: true, status: 'draft' });
    expect(documentTransition('submitted', 'cancel')).toEqual({ ok: true, status: 'submitted' });
    expect(documentTransition('approved', 'cancel')).toMatchObject({ reason: 'document_approved' });
    expect(documentTransition('draft', 'edit', true)).toMatchObject({
      reason: 'document_cancelled',
    });
  });
});
