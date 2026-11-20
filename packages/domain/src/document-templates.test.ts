import { describe, expect, it } from 'vitest';
import {
  checkTemplateApplicability,
  checkTemplateDefinition,
  checkTemplateSettings,
  defaultTemplateSettings,
  type TemplateDefinition,
  type TemplateSettings,
  templateApplies,
  templateFields,
} from './document-templates';
import { DOCUMENT_TEMPLATE_SCOPES } from './vocabulary';

/** An invented work plan: a prefilled section, a choice, a table, a signature. */
const WORK_PLAN: TemplateDefinition = {
  sections: [
    {
      key: 'class_profile',
      title: 'Situazione iniziale della classe',
      source: 'class.students_count',
      fields: [
        { key: 'students', label: 'Numero di studenti', type: 'number', required: true },
        { key: 'profile', label: 'Profilo della classe', type: 'long_text', required: true },
      ],
    },
    {
      key: 'planning',
      title: 'Programmazione',
      fields: [
        {
          key: 'method',
          label: 'Metodologie',
          type: 'multi_choice',
          required: false,
          options: ['Lezione frontale', 'Laboratorio', 'Cooperative learning'],
        },
        {
          key: 'modules',
          label: 'Moduli',
          type: 'table',
          required: true,
          source: 'teaching.topics',
          columns: [
            { key: 'title', label: 'Titolo' },
            { key: 'period', label: 'Periodo' },
          ],
        },
        { key: 'teacher_signature', label: 'Firma del docente', type: 'signature', required: true },
      ],
    },
  ],
};

const codes = (check: ReturnType<typeof checkTemplateDefinition>) =>
  check.ok ? [] : check.problems.map((p) => `${p.code}@${p.path}`);

describe('checkTemplateDefinition', () => {
  it('accepts a well-formed definition', () => {
    expect(checkTemplateDefinition(WORK_PLAN)).toEqual({ ok: true });
    expect(templateFields(WORK_PLAN).map((f) => f.field.key)).toEqual([
      'students',
      'profile',
      'method',
      'modules',
      'teacher_signature',
    ]);
  });

  it('refuses an empty definition and sections without fields', () => {
    expect(codes(checkTemplateDefinition({ sections: [] }))).toEqual(['no_sections@sections']);
    expect(
      codes(checkTemplateDefinition({ sections: [{ key: 'a1', title: 'Vuota', fields: [] }] })),
    ).toEqual(['section_without_fields@sections[0].fields']);
  });

  it('wants keys that are well formed and unique in the whole template', () => {
    const [first, second] = WORK_PLAN.sections;
    const broken: TemplateDefinition = {
      sections: [
        { ...first!, key: 'Profilo classe' },
        {
          ...second!,
          key: 'planning',
          fields: [
            ...second!.fields,
            { key: 'students', label: 'Doppio', type: 'text', required: false },
          ],
        },
        { ...second!, title: '  ' },
      ],
    };
    expect(codes(checkTemplateDefinition(broken))).toEqual([
      'key_invalid@sections[0].key',
      'key_repeated@sections[1].fields[3].key',
      'key_repeated@sections[2].key',
      'label_missing@sections[2].title',
      'key_repeated@sections[2].fields[0].key',
      'key_repeated@sections[2].fields[1].key',
      'key_repeated@sections[2].fields[2].key',
    ]);
  });

  it('checks options, columns and types field by field', () => {
    const fields = [
      { key: 'one', label: 'Scelta', type: 'choice', required: true, options: ['Sì'] },
      { key: 'two', label: 'Scelta', type: 'choice', required: true, options: ['Sì', 'sì '] },
      { key: 'three', label: 'Testo', type: 'text', required: true, options: ['a', 'b'] },
      { key: 'four', label: 'Tabella', type: 'table', required: true },
      {
        key: 'five',
        label: 'Tabella',
        type: 'table',
        required: true,
        columns: [
          { key: 'a', label: 'A' },
          { key: 'a', label: 'B' },
        ],
      },
      {
        key: 'six',
        label: 'Numero',
        type: 'number',
        required: true,
        columns: [{ key: 'a', label: 'A' }],
      },
      { key: 'seven', label: 'Strano', type: 'video', required: true },
    ] as unknown as TemplateDefinition['sections'][number]['fields'];
    expect(
      codes(checkTemplateDefinition({ sections: [{ key: 'main', title: 'Campi', fields }] })),
    ).toEqual([
      'options_missing@sections[0].fields[0].options',
      'options_repeated@sections[0].fields[1].options',
      'options_not_allowed@sections[0].fields[2].options',
      'columns_missing@sections[0].fields[3].columns',
      'columns_repeated@sections[0].fields[4].columns[1].key',
      'columns_not_allowed@sections[0].fields[5].columns',
      'field_type_unknown@sections[0].fields[6].type',
    ]);
  });

  it('checks the sources: form, catalog when given, never on signatures and attachments', () => {
    const withSource = (source: string, type = 'text') =>
      ({
        sections: [
          {
            key: 'main',
            title: 'Dati',
            fields: [{ key: 'value', label: 'Valore', type, required: false, source }],
          },
        ],
      }) as TemplateDefinition;
    expect(checkTemplateDefinition(withSource('teaching.weekly_hours'))).toEqual({ ok: true });
    expect(codes(checkTemplateDefinition(withSource('Ore settimanali')))).toEqual([
      'source_invalid@sections[0].fields[0].source',
    ]);
    expect(
      codes(
        checkTemplateDefinition(withSource('teaching.weekly_hours'), {
          knownSources: ['class.name'],
        }),
      ),
    ).toEqual(['source_unknown@sections[0].fields[0].source']);
    expect(codes(checkTemplateDefinition(withSource('teaching.teacher', 'signature')))).toEqual([
      'source_not_allowed@sections[0].fields[0].source',
    ]);
  });
});

describe('checkTemplateSettings', () => {
  it('starts every scope from defaults that pass', () => {
    for (const scope of DOCUMENT_TEMPLATE_SCOPES) {
      expect(checkTemplateSettings(scope, defaultTemplateSettings(scope))).toEqual({ ok: true });
    }
    expect(defaultTemplateSettings('teaching')).toMatchObject({
      filledBy: ['teaching_teacher'],
      recipients: [{ kind: 'office', office: 'students_office' }],
      channel: 'register',
      protocol: false,
    });
    expect(defaultTemplateSettings('school').filledBy).toEqual(['office']);
  });

  it('refuses fillers out of scope, unknown recipients, albo without protocol, wrong deadlines', () => {
    const settings = {
      ...defaultTemplateSettings('class'),
      filledBy: ['teaching_teacher', 'presidenza', 'presidenza'],
      recipients: [
        { kind: 'office', office: 'students_office' },
        { kind: 'role', role: 'janitor' },
        { kind: 'office', office: 'students_office' },
      ],
      signatures: ['author', 'author'],
      channel: 'fax',
      albo: true,
      deadline: { kind: 'yearly', month: 2, day: 30 },
    } as unknown as TemplateSettings;
    expect(
      (checkTemplateSettings('class', settings) as { problems: { code: string }[] }).problems.map(
        (p) => p.code,
      ),
    ).toEqual([
      'filler_not_in_scope',
      'repeated',
      'recipient_unknown',
      'repeated',
      'repeated',
      'channel_unknown',
      'albo_requires_protocol',
      'deadline_invalid',
    ]);
  });

  it('accepts the deadlines a school uses', () => {
    const base = defaultTemplateSettings('trip');
    for (const deadline of [
      { kind: 'yearly', month: 10, day: 31 },
      { kind: 'yearly', month: 2, day: 29 },
      { kind: 'days_before', days: 15 },
    ] as const) {
      expect(checkTemplateSettings('trip', { ...base, deadline })).toEqual({ ok: true });
    }
    expect(
      checkTemplateSettings('trip', { ...base, deadline: { kind: 'days_before', days: 0 } }),
    ).toMatchObject({ ok: false });
    expect(checkTemplateSettings('trip', { ...base, filledBy: [], recipients: [] })).toMatchObject({
      problems: [
        { code: 'filler_missing', path: 'settings.filledBy' },
        { code: 'recipient_missing', path: 'settings.recipients' },
      ],
    });
  });
});

describe('applicability', () => {
  it('checks school orders and years of course', () => {
    expect(checkTemplateApplicability({ schoolOrders: ['primaria'], classLevels: [1, 5] })).toEqual(
      { ok: true },
    );
    expect(
      checkTemplateApplicability({ schoolOrders: ['università'], classLevels: [0, 2, 2] }),
    ).toEqual({
      ok: false,
      problems: [
        { code: 'school_order_unknown', path: 'schoolOrders[0]' },
        { code: 'class_level_invalid', path: 'classLevels[0]' },
        { code: 'repeated', path: 'classLevels' },
      ],
    });
  });

  it('applies to every class when nothing is chosen, else only to the chosen ones', () => {
    const all = { schoolOrders: [], courseIds: [], classLevels: [] };
    const fifth = { ...all, classLevels: [5] };
    const target = { schoolOrder: null, courseId: 'crs_1', level: 5 };
    expect(templateApplies(all, target)).toBe(true);
    expect(templateApplies(fifth, target)).toBe(true);
    expect(templateApplies(fifth, { ...target, level: 4 })).toBe(false);
    // A class without an order yet (before ORD-2) is not taken by a template for one order.
    expect(templateApplies({ ...all, schoolOrders: ['primaria'] }, target)).toBe(false);
  });
});
