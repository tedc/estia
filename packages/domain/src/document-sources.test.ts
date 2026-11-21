import { describe, expect, it } from 'vitest';
import {
  absenceRate,
  checkPlaceholders,
  checkTemplateSources,
  DOCUMENT_SOURCE_CODES,
  DOCUMENT_SOURCES,
  type DocumentSource,
  dateValue,
  FIELDS_OF_SOURCE_TYPE,
  fillText,
  gradeDistributionValue,
  homeworkList,
  hoursOf,
  listValue,
  numberValue,
  prefillDefinition,
  type SourceValue,
  sourcesOfScope,
  sourcesUsed,
  sourceText,
  tableValue,
  taggedLessons,
  taggedLessonsSource,
  textValue,
  topicsByMonth,
} from './document-sources';
import { checkTemplateDefinition, type TemplateDefinition } from './document-templates';
import { taughtProgrammeDraft } from './documents';
import {
  checkMinutesTemplate,
  DEFAULT_MINUTES_LABELS,
  DEFAULT_MINUTES_TEMPLATE,
  type MinutesFacts,
  type MinutesLabels,
  scrutinyMinutesDraft,
} from './outcomes';
import {
  checkDeclarationText,
  DECLARATION_PLACEHOLDERS,
  DEFAULT_STAFF_CERTIFICATE_POLICY,
  type DeclarationValues,
  fillDeclaration,
} from './staff-certificates';
import {
  DOCUMENT_TEMPLATE_SCOPES,
  LESSON_TAGS,
  SOURCE_PERSONAL_DATA,
  SOURCE_SCOPES,
  SOURCE_VALUE_TYPES,
} from './vocabulary';

/** A value of each type, to prove every source of the catalog fills a field. */
const SAMPLE: Record<SourceValue['type'], SourceValue> = {
  text: { type: 'text', text: 'Testo' },
  number: { type: 'number', number: 18.5 },
  date: { type: 'date', date: '2026-11-20' },
  list: listValue(['Uno', 'Due']),
  table: tableValue([{ a: 'x', b: 2 }]),
};

describe('the catalog of the sources', () => {
  it('has stable codes: unique, of the form <scope>.<name>, prefixed by their scope', () => {
    expect(new Set(DOCUMENT_SOURCE_CODES).size).toBe(DOCUMENT_SOURCES.length);
    for (const s of DOCUMENT_SOURCES) {
      expect(s.code).toMatch(/^[a-z]+\.[a-z][a-z0-9_]*$/);
      expect(s.code.startsWith(`${s.scope}.`)).toBe(true);
      expect(SOURCE_SCOPES).toContain(s.scope);
      expect(SOURCE_VALUE_TYPES).toContain(s.type);
      expect(SOURCE_PERSONAL_DATA).toContain(s.personal);
      expect(s.label.trim()).not.toBe('');
      // A table says its columns; nothing else has any.
      expect(s.columns !== undefined).toBe(s.type === 'table');
      // Every code is a valid source for a template definition (DOC-1).
      expect(
        checkTemplateDefinition(
          {
            sections: [
              {
                key: 's',
                title: 'S',
                fields: [
                  { key: 'f', label: 'F', type: 'long_text', required: false, source: s.code },
                ],
              },
            ],
          },
          { knownSources: DOCUMENT_SOURCE_CODES },
        ),
      ).toEqual({ ok: true });
    }
  });

  it('keeps the codes it gave: they are only added, never renamed', () => {
    // A school's stored template names these: removing or renaming one breaks it.
    for (const code of [
      'school.name',
      'school.year',
      'school.date',
      'class.name',
      'class.coordinator',
      'class.council',
      'class.students_count',
      'class.plans_count',
      'class.absence_rate',
      'class.textbooks',
      'class.trips',
      'class.projects',
      'teaching.subject',
      'teaching.teacher',
      'teaching.weekly_hours',
      'teaching.hours_done',
      'teaching.topics',
      'teaching.homework',
      'teaching.lessons_civic_education',
      'teaching.lessons_orientation',
      'teaching.grade_distribution',
      'teaching.textbooks',
      'person.name',
      'person.assignments',
      'person.appointment_hours',
      'trip.title',
      'trip.classes',
      'trip.companions',
    ])
      expect(DOCUMENT_SOURCE_CODES).toContain(code);
  });

  it('has a source for each lesson tag', () => {
    for (const tag of LESSON_TAGS)
      expect(DOCUMENT_SOURCE_CODES).toContain(taggedLessonsSource(tag));
  });

  it('carries no names of students in what templates are offered, and no health data at all', () => {
    for (const scope of DOCUMENT_TEMPLATE_SCOPES)
      for (const s of sourcesOfScope(scope)) expect(s.personal).not.toBe('student_names');
    for (const s of DOCUMENT_SOURCES)
      expect(`${s.code} ${s.label}`).not.toMatch(/salute|health|diagnos|certificaz|allerg|farmac/i);
    // Of the special needs, only the number.
    expect(DOCUMENT_SOURCES.find((s) => s.code === 'class.plans_count')?.type).toBe('number');
  });

  it('offers to a template the sources of the objects its scope reaches', () => {
    const codes = (scope: (typeof DOCUMENT_TEMPLATE_SCOPES)[number]) =>
      sourcesOfScope(scope).map((s) => s.code);
    expect(codes('teaching')).toEqual(
      expect.arrayContaining(['teaching.topics', 'class.name', 'school.year']),
    );
    expect(codes('teaching')).not.toContain('person.name');
    expect(codes('class')).not.toContain('teaching.topics');
    expect(codes('school').every((c) => c.startsWith('school.'))).toBe(true);
    expect(codes('class')).not.toContain('class.scrutiny_outcomes');
  });

  it('fills a text field from every source, and the fields its type takes', () => {
    for (const s of DOCUMENT_SOURCES) {
      const definition: TemplateDefinition = {
        sections: [
          {
            key: 's',
            title: 'S',
            fields: [{ key: 'f', label: 'F', type: 'long_text', required: false, source: s.code }],
          },
        ],
      };
      const draft = prefillDefinition(definition, { [s.code]: SAMPLE[s.type] });
      expect(draft.prefilled).toEqual(['f']);
      expect(typeof draft.values.f).toBe('string');
      expect(draft.values.f).not.toBe('');
      expect(FIELDS_OF_SOURCE_TYPE[s.type]).toContain('long_text');
    }
  });
});

describe('the value of a source as text', () => {
  it('writes numbers and dates the Italian way', () => {
    expect(sourceText({ type: 'number', number: 18.5 })).toBe('18,5');
    expect(sourceText({ type: 'date', date: '2026-11-20' })).toBe('20/11/2026');
  });
  it('writes a list one item per line, under its headings', () => {
    expect(sourceText(listValue(['a', 'b']))).toBe('- a\n- b');
    expect(
      sourceText(
        listValue([
          { text: 'a', group: 'Ottobre 2026' },
          { text: 'b', group: 'Ottobre 2026' },
          { text: 'c', group: 'Novembre 2026' },
        ]),
      ),
    ).toBe('Ottobre 2026\n- a\n- b\n\nNovembre 2026\n- c');
    expect(sourceText(listValue([]))).toBe('');
  });
  it('writes a table one row per line, in the order of the columns', () => {
    expect(
      sourceText(tableValue([{ teacher: 'Rossi', subject: 'Storia' }]), [
        { key: 'subject', label: 'Materia' },
        { key: 'teacher', label: 'Docente' },
      ]),
    ).toBe('- Storia, Rossi');
  });
});

describe('fillText', () => {
  it('fills the codes of the catalog in one pass, and leaves unknown ones as they are', () => {
    expect(
      fillText('{class.name} – {teaching.subject} {nope.code} {altro}', {
        'class.name': textValue('3ª A {teaching.subject}'),
        'teaching.subject': textValue('Storia'),
      }),
    ).toBe('3ª A {teaching.subject} – Storia {nope.code} {altro}');
  });
  it('leaves a field empty when the data is missing, or writes what the text asks', () => {
    expect(fillText('Ore: {teaching.weekly_hours}.', {})).toBe('Ore: .');
    expect(fillText('Ore: {teaching.weekly_hours}.', {}, { missing: '____' })).toBe('Ore: ____.');
  });
  it('with aliases, only the aliases are placeholders', () => {
    expect(
      fillText(
        '{className} {class.name}',
        { 'class.name': textValue('4ª B') },
        {
          aliases: { className: 'class.name' },
        },
      ),
    ).toBe('4ª B {class.name}');
  });
  it('refuses an unknown placeholder', () => {
    expect(checkPlaceholders('{a} e {b.c}', ['a'])).toEqual({ ok: false, placeholder: 'b.c' });
    expect(checkPlaceholders('{a}', ['a'])).toEqual({ ok: true });
  });
});

const definition = (
  fields: TemplateDefinition['sections'][number]['fields'],
  source?: string,
): TemplateDefinition => ({
  sections: [{ key: 'parte', title: 'Parte', source: source ?? null, fields }],
});

describe('prefillDefinition', () => {
  it('places each value in the field that names it, by its type', () => {
    const draft = prefillDefinition(
      definition([
        { key: 'classe', label: 'Classe', type: 'text', required: true, source: 'class.name' },
        {
          key: 'ore',
          label: 'Ore',
          type: 'number',
          required: true,
          source: 'teaching.weekly_hours',
        },
        { key: 'data', label: 'Data', type: 'date', required: true, source: 'school.date' },
        {
          key: 'libri',
          label: 'Libri',
          type: 'table',
          required: false,
          source: 'class.textbooks',
          columns: [
            { key: 'title', label: 'Titolo' },
            { key: 'note', label: 'Note' },
          ],
        },
        { key: 'note', label: 'Note', type: 'long_text', required: false },
      ]),
      {
        'class.name': textValue('3ª A'),
        'teaching.weekly_hours': numberValue(4),
        'school.date': dateValue('2026-11-20'),
        'class.textbooks': tableValue([{ title: 'Storia viva', isbn: '9788800000001' }]),
      },
    );
    expect(draft).toEqual({
      values: {
        classe: '3ª A',
        ore: 4,
        data: '2026-11-20',
        libri: [{ title: 'Storia viva', note: '' }],
      },
      prefilled: ['classe', 'ore', 'data', 'libri'],
      empty: [],
    });
  });

  it('leaves the field empty when the data is missing, never invents it', () => {
    const draft = prefillDefinition(
      definition([
        { key: 'ore', label: 'Ore', type: 'number', required: true, source: 'teaching.hours_done' },
        {
          key: 'argomenti',
          label: 'Argomenti',
          type: 'long_text',
          required: true,
          source: 'teaching.topics',
        },
        {
          key: 'gite',
          label: 'Uscite',
          type: 'table',
          required: false,
          source: 'class.trips',
          columns: [{ key: 'title', label: 'Uscita' }],
        },
      ]),
      { 'teaching.topics': listValue([]) },
    );
    expect(draft.values).toEqual({ ore: null, argomenti: '', gite: [] });
    expect(draft.empty).toEqual(['ore', 'argomenti', 'gite']);
  });

  it('fills a section source into its first free field that takes it', () => {
    const draft = prefillDefinition(
      definition(
        [
          { key: 'classe', label: 'Classe', type: 'text', required: true, source: 'class.name' },
          { key: 'numero', label: 'Numero', type: 'number', required: false },
          { key: 'testo', label: 'Testo', type: 'long_text', required: false },
        ],
        'teaching.topics',
      ),
      { 'class.name': textValue('3ª A'), 'teaching.topics': listValue(['Il Medioevo']) },
    );
    expect(draft.values).toEqual({ classe: '3ª A', testo: '- Il Medioevo' });
  });

  it('chooses only among the options of a choice', () => {
    const fields: TemplateDefinition['sections'][number]['fields'] = [
      {
        key: 'scelta',
        label: 'Scelta',
        type: 'choice',
        required: false,
        source: 'class.name',
        options: ['3ª A', '3ª B'],
      },
      {
        key: 'classi',
        label: 'Classi',
        type: 'multi_choice',
        required: false,
        source: 'trip.classes',
        options: ['3ª A', '4ª B'],
      },
    ];
    expect(
      prefillDefinition(definition(fields), {
        'class.name': textValue('3ª a'),
        'trip.classes': listValue(['3ª A', '5ª C']),
      }).values,
    ).toEqual({ scelta: '3ª A', classi: ['3ª A'] });
    expect(
      prefillDefinition(definition(fields), { 'class.name': textValue('2ª C') }).values.scelta,
    ).toBeNull();
  });

  it('lists the sources a definition reads, once each', () => {
    expect(
      sourcesUsed(
        definition(
          [
            { key: 'a', label: 'A', type: 'text', required: false, source: 'class.name' },
            { key: 'b', label: 'B', type: 'text', required: false, source: 'class.name' },
          ],
          'teaching.topics',
        ),
      ),
    ).toEqual(['teaching.topics', 'class.name']);
  });
});

describe('checkTemplateSources', () => {
  const field = (type: 'text' | 'number' | 'long_text', source: string) =>
    definition([{ key: 'f', label: 'F', type, required: false, source }]);
  const codes = (problems: { code: string; path: string }[]) =>
    problems.map((p) => `${p.code}@${p.path}`);

  it('accepts the sources of the scope in fields that take them', () => {
    expect(
      checkTemplateSources(
        'teaching',
        field('number', 'teaching.weekly_hours'),
        'author_and_recipients',
      ),
    ).toEqual([]);
    expect(checkTemplateSources('teaching', field('text', 'class.name'), 'families')).toEqual([]);
  });
  it('refuses an unknown code, a source of another scope, a field of the wrong type', () => {
    expect(codes(checkTemplateSources('class', field('text', 'class.nome'), 'families'))).toEqual([
      'source_unknown@sections[0].fields[0].source',
    ]);
    expect(
      codes(checkTemplateSources('class', field('text', 'teaching.subject'), 'families')),
    ).toEqual(['source_not_in_scope@sections[0].fields[0].source']);
    expect(
      codes(
        checkTemplateSources('class', field('text', 'class.scrutiny_outcomes'), 'class_council'),
      ),
    ).toEqual(['source_not_in_scope@sections[0].fields[0].source']);
    expect(
      codes(checkTemplateSources('teaching', field('number', 'teaching.topics'), 'families')),
    ).toEqual(['source_type_mismatch@sections[0].fields[0].source']);
    expect(
      codes(
        checkTemplateSources(
          'teaching',
          definition(
            [{ key: 'n', label: 'N', type: 'number', required: false }],
            'teaching.topics',
          ),
          'families',
        ),
      ),
    ).toEqual(['source_type_mismatch@sections[0].source']);
  });
  it('refuses names of students where the families read the document', () => {
    const catalog: DocumentSource[] = [
      {
        code: 'class.roll',
        scope: 'class',
        type: 'list',
        label: 'Elenco',
        personal: 'student_names',
        inTemplates: true,
      },
    ];
    const def = definition([
      { key: 'f', label: 'F', type: 'long_text', required: false, source: 'class.roll' },
    ]);
    expect(codes(checkTemplateSources('class', def, 'families', catalog))).toEqual([
      'source_personal_data@sections[0].fields[0].source',
    ]);
    expect(checkTemplateSources('class', def, 'class_council', catalog)).toEqual([]);
  });
});

describe('the values from the rows read', () => {
  it('groups the topics by month, without empty or repeated ones', () => {
    expect(
      sourceText(
        topicsByMonth([
          { date: '2026-11-03', topic: 'Le crociate' },
          { date: '2026-10-12', topic: ' Il feudalesimo ' },
          { date: '2026-10-19', topic: 'il feudalesimo' },
          { date: '2026-10-20', topic: '' },
        ]),
      ),
    ).toBe('Ottobre 2026\n- Il feudalesimo\n\nNovembre 2026\n- Le crociate');
  });
  it('lists the homework by due date', () => {
    expect(
      sourceText(
        homeworkList([
          { dueOn: '2026-11-05', text: 'Esercizi 1-3' },
          { dueOn: '2026-10-30', text: ' ' },
        ]),
      ),
    ).toBe('Novembre 2026\n- 05/11/2026: Esercizi 1-3');
  });
  it('puts the tagged lessons in a table of date and topic', () => {
    expect(taggedLessons([{ date: '2026-11-05', topic: 'La Costituzione' }])).toEqual(
      tableValue([{ date: '05/11/2026', topic: 'La Costituzione' }]),
    );
  });
  it('counts the hours and the grades without names', () => {
    expect(hoursOf(1110)).toBe(18.5);
    expect(gradeDistributionValue([6, 6.5, 8, 4.75])).toEqual(
      tableValue([
        { grade: '4', count: 1 },
        { grade: '6', count: 2 },
        { grade: '8', count: 1 },
      ]),
    );
  });
  it('averages the absences in percent; null without a timetable', () => {
    expect(
      absenceRate([
        { absentMinutes: 100, annualMinutes: 1000 },
        { absentMinutes: 50, annualMinutes: 1000 },
        { absentMinutes: 10, annualMinutes: null },
      ]),
    ).toBe(7.5);
    expect(absenceRate([])).toBeNull();
  });
});

/*
 * The engines before DOC-2, copied as they were: the functions of today pass through the one fill
 * and give the same result.
 */
const OLD = /\{([A-Za-z]+)\}/g;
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
function oldMinutes(facts: MinutesFacts, template: string, labels: MinutesLabels): string {
  const students = facts.students
    .map((s) => {
      const outcome = s.outcome ? labels[s.outcome] : labels.undecided;
      const debts = s.debts.length ? ` (${labels.debts}: ${s.debts.join(', ')})` : '';
      return `- ${s.name}: ${outcome}${debts}`;
    })
    .join('\n');
  const values: Record<string, string> = {
    className: facts.className,
    schoolYear: facts.schoolYear,
    periodName: facts.periodName,
    date: facts.date,
    students,
  };
  return template.replace(OLD, (whole, name: string) => values[name] ?? whole);
}
function oldDeclaration(text: string, values: DeclarationValues): string {
  return text.replace(OLD, (whole, name: string) =>
    (DECLARATION_PLACEHOLDERS as readonly string[]).includes(name)
      ? (values[name as keyof DeclarationValues] ?? '____')
      : whole,
  );
}
function oldProgramme(input: Parameters<typeof taughtProgrammeDraft>[0]): string {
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

describe('the functions of today give the same result through the one fill', () => {
  const facts: MinutesFacts = {
    className: '5ª A',
    schoolYear: '2026/27',
    periodName: 'finale',
    date: '10/06/2027',
    students: [
      { name: 'Anna {Bianchi}', outcome: 'admitted', debts: [] },
      { name: 'Luca Verdi', outcome: 'suspended_judgement', debts: ['Matematica', 'Fisica'] },
      { name: 'Sara Neri', outcome: null, debts: [] },
    ],
  };
  const labels = { ...DEFAULT_MINUTES_LABELS, admitted: 'ammessa/o' };

  it('the minutes of a scrutiny', () => {
    for (const template of [
      DEFAULT_MINUTES_TEMPLATE,
      'Verbale {className} {schoolYear} {periodName} {date}\n{students}\n{students}',
      '{students} {unknown} {class.name} {{className}}',
    ]) {
      expect(scrutinyMinutesDraft(facts, template, labels)).toBe(
        oldMinutes(facts, template, labels),
      );
    }
    expect(scrutinyMinutesDraft({ ...facts, students: [] }, DEFAULT_MINUTES_TEMPLATE, labels)).toBe(
      oldMinutes({ ...facts, students: [] }, DEFAULT_MINUTES_TEMPLATE, labels),
    );
    expect(checkMinutesTemplate('{className} {nope}')).toEqual({
      ok: false,
      reason: 'unknown_placeholder',
      placeholder: 'nope',
    });
    expect(checkMinutesTemplate('{className}')).toEqual({ ok: false, reason: 'students_required' });
    expect(checkMinutesTemplate(DEFAULT_MINUTES_TEMPLATE)).toEqual({ ok: true });
  });

  it('the declarations of the personnel', () => {
    const values: DeclarationValues = {
      name: 'Maria {Rossi}',
      qualification: 'Docente',
      employment: null,
      competitionClass: 'A022',
      serviceStart: '01/09/2020',
      weeklyHours: '18 ore',
      school: 'Istituto di prova',
      date: '20/11/2026',
    };
    for (const text of [
      ...DEFAULT_STAFF_CERTIFICATE_POLICY.templates.map((t) => t.body),
      '{name} {employment} {weeklyHours} {other} {school.name} {date}',
    ])
      expect(fillDeclaration(text, values)).toBe(oldDeclaration(text, values));
    expect(checkDeclarationText('{name} {nome}')).toEqual({
      ok: false,
      reason: 'unknown_placeholder',
      placeholder: 'nome',
    });
    expect(checkDeclarationText('{name} {date}')).toEqual({ ok: true });
  });

  it('the programme taught', () => {
    const base = { subjectName: 'Storia', className: '3ª A', schoolYear: '2026/27' };
    for (const lessons of [
      [],
      [{ date: '2026-10-12', topic: '' }],
      [
        { date: '2026-11-03', topic: 'Le crociate' },
        { date: '2026-10-12', topic: 'Il feudalesimo' },
        { date: '2026-10-19', topic: 'IL FEUDALESIMO' },
        { date: '2027-01-10', topic: 'I comuni {e} le signorie' },
      ],
    ])
      expect(taughtProgrammeDraft({ ...base, lessons })).toBe(oldProgramme({ ...base, lessons }));
  });
});
