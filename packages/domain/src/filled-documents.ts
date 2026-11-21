/**
 * Documents filled from a template of the school (DOC-3): the values of the fields, checked
 * against the version of the template the document was born with, the text a person reads, and
 * who may read, write, decide and cancel, from how the person stands to the document.
 *
 * Pure: the API finds the relations (teacher of the post, coordinator of the class, recipient…)
 * and the domain decides. Nothing here is a choice of the school: who fills, who receives and who
 * reads are written in the version of the template.
 */
import { type FieldValue, italianDate } from './document-sources';
import type { TemplateDefinition, TemplateField, TemplateRecipient } from './document-templates';
import { rolesWith } from './permissions';
import type {
  DocumentStatus,
  Role,
  TemplateFiller,
  TemplateRecipientOffice,
  TemplateVisibility,
} from './vocabulary';

export const FILLED_DOCUMENT_LIMITS = {
  text: 2_000,
  longText: 50_000,
  rows: 500,
  cell: 2_000,
} as const;

/** Stable codes of what is wrong in the values of a document: add codes, never rename them. */
export const DOCUMENT_VALUE_PROBLEMS = [
  'field_unknown',
  'value_type',
  'value_too_long',
  'option_unknown',
  'column_unknown',
  'too_many_rows',
  'date_invalid',
  'attachment_invalid',
  'required_missing',
] as const;
export type DocumentValueProblemCode = (typeof DOCUMENT_VALUE_PROBLEMS)[number];

export interface DocumentValueProblem {
  code: DocumentValueProblemCode;
  /** The key of the field: `values.obiettivi`, `values.ore[2].materia`. */
  path: string;
}

export type DocumentValues = Readonly<Record<string, FieldValue | undefined>>;

export type DocumentValuesCheck = { ok: true } | { ok: false; problems: DocumentValueProblem[] };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ATTACHMENT_ID = /^att_[A-Za-z0-9]+$/;

const validDate = (text: string): boolean => {
  if (!ISO_DATE.test(text)) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text;
};

/** Whether a value says nothing: null, blank text, no choice, no row. */
export function isEmptyValue(value: FieldValue | undefined): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const isText = (v: unknown): v is string => typeof v === 'string';

/** The problems of one value of a field, empty when the value fits its type. */
function checkValue(field: TemplateField, value: FieldValue, at: string): DocumentValueProblem[] {
  const problem = (code: DocumentValueProblemCode, path = at) => [{ code, path }];
  if (value === null) return [];
  switch (field.type) {
    case 'text':
    case 'long_text': {
      if (!isText(value)) return problem('value_type');
      const max =
        field.type === 'text' ? FILLED_DOCUMENT_LIMITS.text : FILLED_DOCUMENT_LIMITS.longText;
      return value.length > max ? problem('value_too_long') : [];
    }
    case 'number':
      return typeof value === 'number' && Number.isFinite(value) ? [] : problem('value_type');
    case 'date':
      if (!isText(value)) return problem('value_type');
      return validDate(value) ? [] : problem('date_invalid');
    case 'choice':
      if (!isText(value)) return problem('value_type');
      if (value === '') return [];
      return (field.options ?? []).includes(value) ? [] : problem('option_unknown');
    case 'multi_choice': {
      if (!Array.isArray(value) || !value.every(isText)) return problem('value_type');
      const chosen = value as readonly string[];
      if (new Set(chosen).size !== chosen.length) return problem('value_type');
      return chosen.every((c) => (field.options ?? []).includes(c))
        ? []
        : problem('option_unknown');
    }
    case 'table': {
      if (!Array.isArray(value)) return problem('value_type');
      if (value.length > FILLED_DOCUMENT_LIMITS.rows) return problem('too_many_rows');
      const columns = new Set((field.columns ?? []).map((c) => c.key));
      const problems: DocumentValueProblem[] = [];
      value.forEach((row, r) => {
        if (typeof row !== 'object' || row === null || Array.isArray(row)) {
          problems.push({ code: 'value_type', path: `${at}[${r}]` });
          return;
        }
        for (const [key, cell] of Object.entries(row as Record<string, unknown>)) {
          const path = `${at}[${r}].${key}`;
          if (!columns.has(key)) problems.push({ code: 'column_unknown', path });
          else if (!isText(cell)) problems.push({ code: 'value_type', path });
          else if (cell.length > FILLED_DOCUMENT_LIMITS.cell)
            problems.push({ code: 'value_too_long', path });
        }
      });
      return problems;
    }
    case 'signature':
      // A signature is given (DOC-5), never typed into the values.
      return problem('value_type');
    case 'attachment':
      // The id of a file attached to this document; the API checks that it is.
      return isText(value) && ATTACHMENT_ID.test(value) ? [] : problem('attachment_invalid');
    default:
      return problem('value_type');
  }
}

/**
 * Whether the values fit the definition: only its fields, each of its type. With `complete`
 * (handing in), every required field has a value too; a signature is not asked here, it is
 * given along the path of the document (DOC-5).
 */
export function checkDocumentValues(
  definition: TemplateDefinition,
  values: DocumentValues,
  options: { complete?: boolean } = {},
): DocumentValuesCheck {
  const fields = new Map<string, TemplateField>();
  for (const section of definition.sections)
    for (const field of section.fields) fields.set(field.key, field);
  const problems: DocumentValueProblem[] = [];
  for (const [key, value] of Object.entries(values)) {
    const field = fields.get(key);
    const at = `values.${key}`;
    if (!field) problems.push({ code: 'field_unknown', path: at });
    else if (value !== undefined) problems.push(...checkValue(field, value, at));
  }
  if (options.complete)
    for (const field of fields.values())
      if (field.required && field.type !== 'signature' && isEmptyValue(values[field.key]))
        problems.push({ code: 'required_missing', path: `values.${field.key}` });
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/** Only the fields of the definition, in its order: what a new version stores. */
export function documentValuesOf(
  definition: TemplateDefinition,
  values: DocumentValues,
): Record<string, FieldValue> {
  const result: Record<string, FieldValue> = {};
  for (const section of definition.sections)
    for (const field of section.fields) {
      const value = values[field.key];
      if (value !== undefined) result[field.key] = value;
    }
  return result;
}

const italianNumber = (n: number): string => String(n).replace('.', ',');

function valueText(field: TemplateField, value: FieldValue | undefined): string {
  if (field.type === 'signature') return '(firma)';
  if (isEmptyValue(value)) return '—';
  switch (field.type) {
    case 'number':
      return typeof value === 'number' ? italianNumber(value) : String(value);
    case 'date':
      return typeof value === 'string' ? italianDate(value) : String(value);
    case 'multi_choice':
      return (value as readonly string[]).join(', ');
    case 'table': {
      const columns = field.columns ?? [];
      const rows = value as readonly Readonly<Record<string, string>>[];
      return [
        columns.map((c) => c.label).join(' | '),
        ...rows.map((row) => columns.map((c) => row[c.key] ?? '').join(' | ')),
      ].join('\n');
    }
    case 'attachment':
      return '(allegato)';
    default:
      return String(value);
  }
}

/**
 * The document as text, section by section: what the people who do not read the fields one by
 * one see (and the body the documents of today keep), never empty. The template's name heads it.
 */
export function documentText(
  title: string,
  definition: TemplateDefinition,
  values: DocumentValues,
): string {
  const lines: string[] = [title.trim() || 'Documento'];
  for (const section of definition.sections) {
    lines.push('', section.title);
    for (const field of section.fields) {
      const text = valueText(field, values[field.key]);
      const long = field.type === 'long_text' || field.type === 'table' || text.includes('\n');
      lines.push(long ? `${field.label}:\n${text}` : `${field.label}: ${text}`);
    }
  }
  return lines.join('\n');
}

// ——— Who reads and writes ———

/**
 * How a person stands to a filled document. The fillers of the template (`teaching_teacher`,
 * `class_coordinator`, …, `office`, `presidenza`) are what the person is for the object; then the
 * author, a recipient, a teacher of the class of the object, a family of the class.
 */
export type DocumentRelation = TemplateFiller | 'author' | 'recipient' | 'class_teacher' | 'family';

export interface FilledDocumentRights {
  read: boolean;
  /** Write new versions and hand it in. */
  write: boolean;
  /** Approve it or send it back (the path of approval is DOC-5: today, the presidenza). */
  decide: boolean;
  /** Cancel it with a reason while it is not approved. */
  cancel: boolean;
}

/**
 * What a person may do with a document of a template: who fills writes it; the presidenza and
 * the recipients always read it; the author reads what they wrote; the class council reads it when
 * the template says so, and the families once approved when the template says so.
 */
export function filledDocumentRights(
  settings: { filledBy: readonly TemplateFiller[]; visibility: TemplateVisibility },
  relations: ReadonlySet<DocumentRelation>,
  status: DocumentStatus,
): FilledDocumentRights {
  const write = settings.filledBy.some((filler) => relations.has(filler));
  const presidenza = relations.has('presidenza');
  const read =
    write ||
    presidenza ||
    relations.has('author') ||
    relations.has('recipient') ||
    (settings.visibility !== 'author_and_recipients' && relations.has('class_teacher')) ||
    (settings.visibility === 'families' && status === 'approved' && relations.has('family'));
  return { read, write, decide: presidenza, cancel: write || presidenza };
}

const PRESIDENZA_ROLES = rolesWith('presidenza');

/** The roles of the people of an office that receives documents inside the register. */
export const RECIPIENT_OFFICE_ROLES: Record<TemplateRecipientOffice, readonly Role[]> = {
  students_office: ['secretary', 'admin_assistant_students'],
  staff_office: ['secretary', 'admin_assistant_staff'],
  presidenza: PRESIDENZA_ROLES,
  dsga: ['dsga'],
};

/** The roles of `office` as a filler: the secretariat, without the presidenza (its own filler). */
export const OFFICE_FILLER_ROLES: readonly Role[] = [
  ...new Set([...rolesWith('register.admin'), ...rolesWith('staff.admin')]),
].filter((role) => !PRESIDENZA_ROLES.includes(role));

/** Whether a person with these roles is among the recipients of a template. */
export function isRecipient(
  recipients: readonly TemplateRecipient[],
  roles: readonly Role[],
): boolean {
  return recipients.some((recipient) =>
    recipient.kind === 'office'
      ? (RECIPIENT_OFFICE_ROLES[recipient.office] ?? []).some((r) => roles.includes(r))
      : roles.includes(recipient.role),
  );
}
