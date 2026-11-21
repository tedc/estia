/**
 * The catalog of the sources that prefill a document (DOC-2), and the one fill of the register.
 *
 * The register already holds most of what a teacher copies by hand into a document: the class,
 * the subject, the hours, the topics of the signed lessons, the books, the trips. A source is one
 * of those data, with a stable code (`teaching.topics`), the object it hangs on (`SourceScope`)
 * and the type it returns (`SourceValueType`). A template of DOC-1 names a source on a field, an
 * older text names it as a `{placeholder}`: both are filled here, in one pass, from data the API
 * has already read inside `withTenant()` with the permissions of who fills the document.
 *
 * Add codes, never rename them: a template stored by a school names them.
 */
import type {
  TemplateColumn,
  TemplateDefinition,
  TemplateField,
  TemplateProblem,
} from './document-templates';
import { gradeDistribution } from './statistics';
import {
  type DocumentTemplateScope,
  LESSON_TAGS,
  type LessonTag,
  type SourcePersonalData,
  type SourceScope,
  type SourceValueType,
  type TemplateFieldType,
  type TemplateVisibility,
} from './vocabulary';

/** A source of the catalog. */
export interface DocumentSource {
  /** Stable: `<scope>.<name>`, lower case. */
  code: string;
  scope: SourceScope;
  type: SourceValueType;
  /** What it is, in the words of the school (Italian, shown to who writes a template). */
  label: string;
  /** The columns of a `table` source, and only of it. */
  columns?: readonly TemplateColumn[];
  personal: SourcePersonalData;
  /**
   * Whether a template may name it. A source of one flow only (the outcomes of a scrutiny, which
   * the minutes of that scrutiny fill) is in the catalog so the codes stay one, but not offered.
   */
  inTemplates: boolean;
}

const source = (
  code: string,
  type: SourceValueType,
  label: string,
  more: Partial<Pick<DocumentSource, 'columns' | 'personal' | 'inTemplates'>> = {},
): DocumentSource => ({
  code,
  scope: code.slice(0, code.indexOf('.')) as SourceScope,
  type,
  label,
  personal: more.personal ?? 'none',
  inTemplates: more.inTemplates ?? true,
  ...(more.columns ? { columns: more.columns } : {}),
});

const TAG_LABELS: Record<LessonTag, string> = {
  civic_education: 'educazione civica',
  orientation: 'orientamento',
};

const DATE_TOPIC: readonly TemplateColumn[] = [
  { key: 'date', label: 'Data' },
  { key: 'topic', label: 'Argomento' },
];
const BOOK_COLUMNS: readonly TemplateColumn[] = [
  { key: 'subject', label: 'Materia' },
  { key: 'title', label: 'Titolo' },
  { key: 'authors', label: 'Autori' },
  { key: 'publisher', label: 'Editore' },
  { key: 'isbn', label: 'ISBN' },
];

/** The code of the source of the lessons with a tag: one per tag, so a new tag adds a code. */
export const taggedLessonsSource = (tag: LessonTag): string => `teaching.lessons_${tag}`;

/**
 * The catalog, in the order a template editor offers it. Of the special needs only the number;
 * no source carries health data, and only the outcomes of a scrutiny carry names of students.
 */
export const DOCUMENT_SOURCES: readonly DocumentSource[] = [
  source('school.name', 'text', 'Nome della scuola'),
  source('school.year', 'text', 'Anno scolastico'),
  source('school.date', 'date', 'Data del documento'),

  source('class.name', 'text', 'Classe'),
  source('class.coordinator', 'text', 'Coordinatore della classe', { personal: 'staff_names' }),
  source('class.council', 'table', 'Composizione del consiglio di classe', {
    personal: 'staff_names',
    columns: [
      { key: 'subject', label: 'Materia' },
      { key: 'teacher', label: 'Docente' },
    ],
  }),
  source('class.students_count', 'number', 'Numero degli studenti'),
  source('class.plans_count', 'number', 'Studenti con PDP o PEI (solo il numero)'),
  source('class.absence_rate', 'number', 'Assenze della classe in percentuale (media)'),
  source('class.textbooks', 'table', 'Libri adottati dalla classe', { columns: BOOK_COLUMNS }),
  source('class.trips', 'table', 'Uscite e viaggi della classe', {
    columns: [
      { key: 'date', label: 'Data' },
      { key: 'title', label: 'Uscita' },
      { key: 'destination', label: 'Meta' },
    ],
  }),
  source('class.projects', 'list', 'Progetti della classe'),
  source('class.scrutiny_period', 'text', 'Periodo dello scrutinio', { inTemplates: false }),
  source('class.scrutiny_date', 'date', 'Data dello scrutinio', { inTemplates: false }),
  source('class.scrutiny_outcomes', 'list', 'Esiti dello scrutinio', {
    personal: 'student_names',
    inTemplates: false,
  }),

  source('teaching.subject', 'text', 'Materia'),
  source('teaching.teacher', 'text', 'Docente', { personal: 'staff_names' }),
  source('teaching.weekly_hours', 'number', 'Ore settimanali'),
  source('teaching.hours_done', 'number', 'Ore svolte'),
  source('teaching.topics', 'list', 'Argomenti delle lezioni firmate, per mese'),
  source('teaching.homework', 'list', 'Compiti assegnati'),
  ...LESSON_TAGS.map((tag) =>
    source(taggedLessonsSource(tag), 'table', `Lezioni di ${TAG_LABELS[tag]}`, {
      columns: DATE_TOPIC,
    }),
  ),
  source('teaching.grade_distribution', 'table', 'Distribuzione dei voti, senza nomi', {
    columns: [
      { key: 'grade', label: 'Voto' },
      { key: 'count', label: 'Numero di voti' },
    ],
  }),
  source('teaching.textbooks', 'table', 'Libri adottati per la materia', { columns: BOOK_COLUMNS }),

  source('person.name', 'text', 'Nome e cognome', { personal: 'staff_names' }),
  source('person.qualification', 'text', 'Qualifica'),
  source('person.employment', 'text', 'Rapporto di lavoro'),
  source('person.competition_class', 'text', 'Classe di concorso'),
  source('person.service_start', 'date', 'In servizio nella scuola dal'),
  source('person.weekly_hours', 'text', 'Orario settimanale'),
  source('person.assignments', 'table', 'Incarichi dell’anno', {
    columns: [
      { key: 'title', label: 'Incarico' },
      { key: 'from', label: 'Dal' },
      { key: 'to', label: 'Al' },
    ],
  }),
  source('person.appointment_hours', 'number', 'Ore degli incarichi accettati'),

  source('trip.title', 'text', 'Uscita'),
  source('trip.destination', 'text', 'Meta'),
  source('trip.starts_on', 'date', 'Data di partenza'),
  source('trip.ends_on', 'date', 'Data di ritorno'),
  source('trip.classes', 'list', 'Classi'),
  source('trip.participants_count', 'number', 'Numero dei partecipanti'),
  source('trip.companions', 'list', 'Accompagnatori', { personal: 'staff_names' }),
];

const BY_CODE = new Map(DOCUMENT_SOURCES.map((s) => [s.code, s]));

/** The source of a code, or undefined. */
export const documentSource = (code: string): DocumentSource | undefined => BY_CODE.get(code);

/** The codes of the catalog. */
export const DOCUMENT_SOURCE_CODES: readonly string[] = DOCUMENT_SOURCES.map((s) => s.code);

/**
 * The objects a template of a scope reaches: a teaching post is of a class, so a template of a
 * teaching post reads the class too. The school is reached by every template.
 */
export const SOURCE_SCOPES_OF_TEMPLATE: Record<DocumentTemplateScope, readonly SourceScope[]> = {
  teaching: ['school', 'teaching', 'class'],
  class: ['school', 'class'],
  person: ['school', 'person'],
  project: ['school', 'project'],
  trip: ['school', 'trip'],
  department: ['school'],
  campus: ['school'],
  school: ['school'],
};

/** The sources a template of a scope may name, in the order of the catalog. */
export function sourcesOfScope(
  scope: DocumentTemplateScope,
  catalog: readonly DocumentSource[] = DOCUMENT_SOURCES,
): DocumentSource[] {
  const reached = SOURCE_SCOPES_OF_TEMPLATE[scope];
  return catalog.filter((s) => s.inTemplates && reached.includes(s.scope));
}

// ——— Values ———

export type SourceCell = string | number | null;
/** An item of a list; `group` puts it under a heading (the month of a topic). */
export interface SourceListItem {
  text: string;
  group?: string;
}

/** The value of a source, as the API has read it. */
export type SourceValue =
  | { type: 'text'; text: string }
  | { type: 'number'; number: number }
  /** ISO date, `2026-11-20`. */
  | { type: 'date'; date: string }
  | { type: 'list'; items: readonly SourceListItem[] }
  | { type: 'table'; rows: readonly Readonly<Record<string, SourceCell>>[] };

/** The values read for a document, by source code; a missing one leaves its field empty. */
export type SourceValues = Readonly<Record<string, SourceValue | null | undefined>>;

export const textValue = (text: string | null | undefined): SourceValue | null =>
  text === null || text === undefined ? null : { type: 'text', text };
export const numberValue = (number: number | null | undefined): SourceValue | null =>
  number === null || number === undefined || !Number.isFinite(number)
    ? null
    : { type: 'number', number };
export const dateValue = (date: string | null | undefined): SourceValue | null =>
  date ? { type: 'date', date } : null;
export const listValue = (items: readonly (string | SourceListItem)[]): SourceValue => ({
  type: 'list',
  items: items.map((i) => (typeof i === 'string' ? { text: i } : i)),
});
export const tableValue = (rows: readonly Readonly<Record<string, SourceCell>>[]): SourceValue => ({
  type: 'table',
  rows,
});

/** `2026-11-20` → `20/11/2026`. */
export const italianDate = (iso: string): string =>
  `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** A number as an Italian text writes it: `12,5`. */
const italianNumber = (n: number): string => String(n).replace('.', ',');

const cellText = (cell: SourceCell): string =>
  cell === null ? '' : typeof cell === 'number' ? italianNumber(cell) : cell;

/**
 * A value as text: a list one item per line (`- item`), under its headings when it has groups
 * (a blank line between two groups); a table one row per line, the cells in the order of the
 * columns of the source.
 */
export function sourceText(value: SourceValue, columns?: readonly TemplateColumn[]): string {
  switch (value.type) {
    case 'text':
      return value.text;
    case 'number':
      return italianNumber(value.number);
    case 'date':
      return italianDate(value.date);
    case 'list': {
      const lines: string[] = [];
      let group: string | undefined;
      for (const item of value.items) {
        if (item.group !== undefined && item.group !== group) {
          if (lines.length > 0) lines.push('');
          lines.push(item.group);
        }
        group = item.group;
        lines.push(`- ${item.text}`);
      }
      return lines.join('\n');
    }
    case 'table':
      return value.rows
        .map((row) => {
          const keys = columns ? columns.map((c) => c.key) : Object.keys(row);
          return `- ${keys
            .map((k) => cellText(row[k] ?? null))
            .filter((t) => t !== '')
            .join(', ')}`;
        })
        .join('\n');
  }
}

// ——— Texts with placeholders ———

/**
 * A placeholder: `{teaching.subject}`, or the older names of the minutes and the declarations
 * (`{className}`), which a text keeps as aliases of a code.
 */
const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)*)\}/g;

export interface FillTextOptions {
  /**
   * The names a text uses for the codes (`className` → `class.name`): with aliases, only they are
   * placeholders. Without, the codes of the catalog are.
   */
  aliases?: Readonly<Record<string, string>>;
  /** What a placeholder without data becomes: nothing by default, `____` in a declaration. */
  missing?: string;
}

const codeOf = (name: string, options: FillTextOptions): string | undefined =>
  options.aliases
    ? Object.hasOwn(options.aliases, name)
      ? options.aliases[name]
      : undefined
    : BY_CODE.has(name)
      ? name
      : undefined;

export type PlaceholderCheck = { ok: true } | { ok: false; placeholder: string };

/** A text only with known placeholders: a typo would stay in the document. */
export function checkPlaceholders(text: string, known: readonly string[]): PlaceholderCheck {
  for (const match of text.matchAll(PLACEHOLDER)) {
    const name = match[1] ?? '';
    if (!known.includes(name)) return { ok: false, placeholder: name };
  }
  return { ok: true };
}

/**
 * The one fill of a text: every known placeholder becomes the text of its value, in one pass, so
 * a value with braces stays as it is; an unknown placeholder stays as it is.
 */
export function fillText(
  text: string,
  values: SourceValues,
  options: FillTextOptions = {},
): string {
  return text.replace(PLACEHOLDER, (whole, name: string) => {
    const code = codeOf(name, options);
    if (code === undefined) return whole;
    const value = values[code];
    return value ? sourceText(value, documentSource(code)?.columns) : (options.missing ?? '');
  });
}

// ——— Templates ———

/** The value of a field of a filled document. */
export type FieldValue =
  | string
  | number
  | readonly string[]
  | readonly Readonly<Record<string, string>>[]
  | null;

/** The field types a value of a source can fill. */
export const FIELDS_OF_SOURCE_TYPE: Record<SourceValueType, readonly TemplateFieldType[]> = {
  text: ['text', 'long_text', 'choice', 'multi_choice'],
  number: ['number', 'text', 'long_text'],
  date: ['date', 'text', 'long_text'],
  list: ['long_text', 'multi_choice', 'table'],
  table: ['table', 'long_text'],
};

const fits = (type: SourceValueType, field: TemplateFieldType) =>
  FIELDS_OF_SOURCE_TYPE[type].includes(field);

/**
 * Which field each source fills: a field names its own; a section's source fills the first field
 * of the section without its own source that its type fits. Codes not in the catalog are skipped.
 */
export function sourceTargets(
  definition: TemplateDefinition,
  catalog: readonly DocumentSource[] = DOCUMENT_SOURCES,
): { field: TemplateField; source: DocumentSource }[] {
  const known = new Map(catalog.map((s) => [s.code, s]));
  const targets: { field: TemplateField; source: DocumentSource }[] = [];
  for (const section of definition.sections) {
    for (const field of section.fields) {
      const own = field.source ? known.get(field.source) : undefined;
      if (own) targets.push({ field, source: own });
    }
    const whole = section.source ? known.get(section.source) : undefined;
    if (!whole) continue;
    const field = section.fields.find((f) => !f.source && fits(whole.type, f.type));
    if (field) targets.push({ field, source: whole });
  }
  return targets;
}

/** The codes a definition reads, once each, in the order of the document. */
export function sourcesUsed(definition: TemplateDefinition): string[] {
  const codes = definition.sections.flatMap((s) => [
    ...(s.source ? [s.source] : []),
    ...s.fields.flatMap((f) => (f.source ? [f.source] : [])),
  ]);
  return [...new Set(codes)];
}

/**
 * Whether the sources of a definition fit a template: known to the catalog and offered to
 * templates, reached by its scope, of a type the field takes, and without names of students when
 * the families read the document. Codes added at the end of `TEMPLATE_PROBLEMS`.
 */
export function checkTemplateSources(
  scope: DocumentTemplateScope,
  definition: TemplateDefinition,
  visibility: TemplateVisibility,
  catalog: readonly DocumentSource[] = DOCUMENT_SOURCES,
): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const known = new Map(catalog.map((s) => [s.code, s]));
  const reached = SOURCE_SCOPES_OF_TEMPLATE[scope] ?? [];
  const check = (code: string, path: string, fieldType: TemplateFieldType | null) => {
    const found = known.get(code);
    if (!found) return problems.push({ code: 'source_unknown', path });
    if (!found.inTemplates || !reached.includes(found.scope))
      return problems.push({ code: 'source_not_in_scope', path });
    if (found.personal === 'student_names' && visibility === 'families')
      return problems.push({ code: 'source_personal_data', path });
    if (fieldType !== null && !fits(found.type, fieldType))
      return problems.push({ code: 'source_type_mismatch', path });
  };
  definition.sections.forEach((section, s) => {
    section.fields.forEach((field, f) => {
      if (field.source) check(field.source, `sections[${s}].fields[${f}].source`, field.type);
    });
    if (!section.source) return;
    const path = `sections[${s}].source`;
    const before = problems.length;
    check(section.source, path, null);
    const found = known.get(section.source);
    if (
      problems.length === before &&
      found &&
      !section.fields.some((f) => !f.source && fits(found.type, f.type))
    )
      problems.push({ code: 'source_type_mismatch', path });
  });
  return problems;
}

/** The draft of a document: the prefilled values by field key, and which sources had no data. */
export interface Prefill {
  values: Record<string, FieldValue>;
  /** Fields filled from a source with data. */
  prefilled: string[];
  /** Fields whose source had no data: left empty, never invented. */
  empty: string[];
}

const emptyOf = (type: TemplateFieldType): FieldValue =>
  type === 'multi_choice' || type === 'table'
    ? []
    : type === 'text' || type === 'long_text'
      ? ''
      : null;

const optionOf = (options: readonly string[] | undefined, text: string): string | undefined =>
  options?.find((o) => o.trim().toLowerCase() === text.trim().toLowerCase());

function fieldValue(
  field: TemplateField,
  source: DocumentSource,
  value: SourceValue,
): FieldValue | null {
  switch (field.type) {
    case 'text':
    case 'long_text':
      return sourceText(value, source.columns);
    case 'number':
      return value.type === 'number' ? value.number : null;
    case 'date':
      return value.type === 'date' ? value.date : null;
    case 'choice':
      return value.type === 'text' ? (optionOf(field.options, value.text) ?? null) : null;
    case 'multi_choice': {
      const texts =
        value.type === 'list'
          ? value.items.map((i) => i.text)
          : value.type === 'text'
            ? [value.text]
            : [];
      const chosen = texts
        .map((t) => optionOf(field.options, t))
        .filter((o): o is string => o !== undefined);
      return chosen.length > 0 ? [...new Set(chosen)] : null;
    }
    case 'table': {
      const columns = field.columns ?? [];
      const first = columns[0]?.key;
      if (value.type === 'list' && first)
        return value.items.map((i) =>
          Object.fromEntries(columns.map((c) => [c.key, c.key === first ? i.text : ''])),
        );
      if (value.type === 'table')
        return value.rows.map((row) =>
          Object.fromEntries(columns.map((c) => [c.key, cellText(row[c.key] ?? null)])),
        );
      return null;
    }
    default:
      return null;
  }
}

/**
 * The one fill of a template: template + data → draft. Pure: the API reads the data, this only
 * places it. A field whose source has no data (or data its type does not take) stays empty; a
 * field without a source is not in the draft, the person writes it.
 */
export function prefillDefinition(
  definition: TemplateDefinition,
  values: SourceValues,
  catalog: readonly DocumentSource[] = DOCUMENT_SOURCES,
): Prefill {
  const result: Prefill = { values: {}, prefilled: [], empty: [] };
  for (const { field, source } of sourceTargets(definition, catalog)) {
    const value = values[source.code];
    const filled = value ? fieldValue(field, source, value) : null;
    const isEmpty =
      filled === null || filled === '' || (Array.isArray(filled) && filled.length === 0);
    result.values[field.key] = isEmpty ? emptyOf(field.type) : filled;
    (isEmpty ? result.empty : result.prefilled).push(field.key);
  }
  return result;
}

// ——— From the rows the API read to the values ———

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

/** «Ottobre 2026» from `2026-10-12`. */
export function monthHeading(iso: string): string {
  const label = `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
  return `${label[0]?.toUpperCase()}${label.slice(1)}`;
}

/**
 * The topics of the signed lessons month by month, in date order, without repeating a topic
 * (whatever its case) and without empty ones: the source `teaching.topics`.
 */
export function topicsByMonth(lessons: readonly { date: string; topic: string }[]): SourceValue {
  const sorted = [...lessons].sort((a, b) => a.date.localeCompare(b.date));
  const seen = new Set<string>();
  const items: SourceListItem[] = [];
  for (const lesson of sorted) {
    const topic = lesson.topic.trim();
    if (topic === '' || seen.has(topic.toLowerCase())) continue;
    seen.add(topic.toLowerCase());
    items.push({ text: topic, group: monthHeading(lesson.date) });
  }
  return listValue(items);
}

/** The homework assigned, by due date, month by month: the source `teaching.homework`. */
export function homeworkList(rows: readonly { dueOn: string; text: string }[]): SourceValue {
  const sorted = [...rows].sort((a, b) => a.dueOn.localeCompare(b.dueOn));
  return listValue(
    sorted
      .filter((r) => r.text.trim() !== '')
      .map((r) => ({
        text: `${italianDate(r.dueOn)}: ${r.text.trim()}`,
        group: monthHeading(r.dueOn),
      })),
  );
}

/** The lessons with a tag, as a table of date and topic, in date order. */
export function taggedLessons(lessons: readonly { date: string; topic: string }[]): SourceValue {
  return tableValue(
    [...lessons]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({ date: italianDate(l.date), topic: l.topic.trim() })),
  );
}

/** Minutes → hours with at most one decimal: 1110 → 18,5. */
export const hoursOf = (minutes: number): number => Math.round((minutes / 60) * 10) / 10;

/**
 * How many grades of 1–10 there are, without names: only the grades that occur, from the lowest
 * (`teaching.grade_distribution`).
 */
export function gradeDistributionValue(values: readonly number[]): SourceValue {
  return tableValue(
    gradeDistribution(values)
      .filter((g) => g.count > 0)
      .map((g) => ({ grade: String(g.grade), count: g.count })),
  );
}

/**
 * The absences of a class in percent: the mean of each student's missed share of their annual
 * timetable, one decimal; null when no student has a timetable (`class.absence_rate`).
 */
export function absenceRate(
  students: readonly { absentMinutes: number; annualMinutes: number | null }[],
): number | null {
  const known = students.filter((s) => s.annualMinutes !== null && s.annualMinutes > 0);
  if (known.length === 0) return null;
  const mean =
    known.reduce((sum, s) => sum + s.absentMinutes / (s.annualMinutes as number), 0) / known.length;
  return Math.round(mean * 1000) / 10;
}
