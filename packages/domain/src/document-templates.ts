/**
 * School document templates (DOC-1, one engine for every document the school writes): the school
 * defines its templates — sections, typed fields, which fields the register fills and from which
 * source (the catalog of the sources is DOC-2), who fills, who receives, signatures, channel,
 * protocol, albo, visibility, proposed deadline — and the register fills them (DOC-3). A template
 * has versions, only added: a document stays bound to the version it was born with.
 *
 * Pure: a definition is checked here, never in the API, and a wrong one returns stable codes with
 * the path of the problem, so an interface can point at the field.
 */
import { ACT_CHANNELS, type ActChannel } from './paper-or-register';
import {
  type DocumentTemplateScope,
  ROLES,
  type Role,
  TEMPLATE_FIELD_TYPES,
  TEMPLATE_FILLERS,
  TEMPLATE_RECIPIENT_OFFICES,
  TEMPLATE_SIGNERS,
  TEMPLATE_VISIBILITIES,
  type TemplateFieldType,
  type TemplateFiller,
  type TemplateRecipientOffice,
  type TemplateSigner,
  type TemplateVisibility,
} from './vocabulary';

/**
 * The school orders (ordini di scuola) a template applies to; empty = all.
 * TODO(ORD-2): ORD-2 brings the vocabulary of the orders into `vocabulary.ts`; this local list is
 * the proposal of ORD-1 and is replaced by it (the stored values must match, or be migrated).
 */
export const TEMPLATE_SCHOOL_ORDERS = [
  'infanzia',
  'primaria',
  'secondaria_primo_grado',
  'secondaria_secondo_grado',
  'cpia_alfabetizzazione',
  'cpia_primo_livello',
  'adulti_secondo_livello',
] as const;
export type TemplateSchoolOrder = (typeof TEMPLATE_SCHOOL_ORDERS)[number];

export const TEMPLATE_LIMITS = {
  sections: 50,
  fieldsPerSection: 100,
  options: 50,
  columns: 20,
  keyLength: 40,
  labelLength: 300,
  helpLength: 2000,
} as const;

export interface TemplateColumn {
  key: string;
  label: string;
}

export interface TemplateField {
  /** Stable within the template: the filled document keeps its values by this key. */
  key: string;
  label: string;
  type: TemplateFieldType;
  required: boolean;
  help?: string | null;
  /** The source of the data that prefills it (a code of the DOC-2 catalog); none = by hand. */
  source?: string | null;
  /** The choices of `choice` and `multi_choice`, and only of them. */
  options?: readonly string[];
  /** The columns of a `table`, and only of it. */
  columns?: readonly TemplateColumn[];
}

export interface TemplateSection {
  key: string;
  title: string;
  help?: string | null;
  /** A source that prefills the whole section (a list of topics, a table of hours). */
  source?: string | null;
  fields: readonly TemplateField[];
}

/** The sections in the order they appear in the document. */
export interface TemplateDefinition {
  sections: readonly TemplateSection[];
}

export type TemplateRecipient =
  | { kind: 'office'; office: TemplateRecipientOffice }
  | { kind: 'role'; role: Role };

export type TemplateDeadline =
  | { kind: 'none' }
  /** A day of the school year, e.g. 31 October. */
  | { kind: 'yearly'; month: number; day: number }
  /** Some days before the event of the document (a trip, a meeting). */
  | { kind: 'days_before'; days: number };

/** The other choices of a version (DOC-1, point 4). The path of approval is DOC-5. */
export interface TemplateSettings {
  filledBy: readonly TemplateFiller[];
  recipients: readonly TemplateRecipient[];
  signatures: readonly TemplateSigner[];
  channel: ActChannel;
  protocol: boolean;
  albo: boolean;
  visibility: TemplateVisibility;
  deadline: TemplateDeadline;
}

/** Who fills a document of a scope, besides the office and the presidenza, who fit every scope. */
export const FILLERS_OF_SCOPE: Record<DocumentTemplateScope, readonly TemplateFiller[]> = {
  teaching: ['teaching_teacher'],
  class: ['class_coordinator', 'class_council'],
  person: ['person'],
  project: ['project_referent'],
  trip: ['trip_leader'],
  department: ['department_coordinator'],
  campus: ['campus_head'],
  school: [],
};
const FILLERS_OF_EVERY_SCOPE: readonly TemplateFiller[] = ['office', 'presidenza'];

/**
 * The initial choices of a new template of a scope, which the school changes: filled by whoever
 * the scope suggests, received by the students' office inside the register, signed by its author,
 * no protocol nor albo, read only by its author and recipients, no deadline.
 */
export function defaultTemplateSettings(scope: DocumentTemplateScope): TemplateSettings {
  const own = FILLERS_OF_SCOPE[scope];
  return {
    filledBy: own.length > 0 ? [own[0] as TemplateFiller] : ['office'],
    recipients: [{ kind: 'office', office: 'students_office' }],
    signatures: ['author'],
    channel: 'register',
    protocol: false,
    albo: false,
    visibility: 'author_and_recipients',
    deadline: { kind: 'none' },
  };
}

/** Stable codes of what is wrong in a template: add codes, never rename them. */
export const TEMPLATE_PROBLEMS = [
  'no_sections',
  'too_many_sections',
  'too_many_fields',
  'key_invalid',
  'key_repeated',
  'label_missing',
  'text_too_long',
  'section_without_fields',
  'field_type_unknown',
  'options_missing',
  'options_repeated',
  'options_not_allowed',
  'columns_missing',
  'columns_repeated',
  'columns_not_allowed',
  'source_invalid',
  'source_unknown',
  'source_not_allowed',
  'filler_missing',
  'filler_unknown',
  'filler_not_in_scope',
  'recipient_missing',
  'recipient_unknown',
  'signer_unknown',
  'repeated',
  'channel_unknown',
  'visibility_unknown',
  'deadline_invalid',
  'albo_requires_protocol',
  'school_order_unknown',
  'class_level_invalid',
] as const;
export type TemplateProblemCode = (typeof TEMPLATE_PROBLEMS)[number];

export interface TemplateProblem {
  code: TemplateProblemCode;
  /** Where: `sections[0].fields[2].options`, `settings.filledBy[1]`. */
  path: string;
}

export type TemplateCheck = { ok: true } | { ok: false; problems: TemplateProblem[] };

const KEY = /^[a-z][a-z0-9_]*$/;
/** A source code of the DOC-2 catalog: `class.students_count`, `teaching.topics`. */
const SOURCE = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
/** Fields the register cannot prefill: a signature is given, an attachment is uploaded. */
const NOT_PREFILLED: readonly TemplateFieldType[] = ['signature', 'attachment'];
const WITH_OPTIONS: readonly TemplateFieldType[] = ['choice', 'multi_choice'];

export interface TemplateCheckOptions {
  /**
   * The source codes the register knows (the DOC-2 catalog). Omitted: only the form of a code is
   * checked, until the catalog exists.
   */
  knownSources?: readonly string[];
}

const blank = (text: unknown): boolean => typeof text !== 'string' || text.trim() === '';

/** Whether a definition is usable: every problem, in the order of the document. */
export function checkTemplateDefinition(
  definition: TemplateDefinition,
  options: TemplateCheckOptions = {},
): TemplateCheck {
  const problems: TemplateProblem[] = [];
  const add = (code: TemplateProblemCode, path: string) => problems.push({ code, path });
  const sections: readonly TemplateSection[] = Array.isArray(definition?.sections)
    ? definition.sections
    : [];
  if (sections.length === 0) add('no_sections', 'sections');
  if (sections.length > TEMPLATE_LIMITS.sections) add('too_many_sections', 'sections');

  const checkSource = (source: string | null | undefined, path: string) => {
    if (source === undefined || source === null) return;
    if (typeof source !== 'string' || !SOURCE.test(source) || source.length > 100)
      add('source_invalid', path);
    else if (options.knownSources && !options.knownSources.includes(source))
      add('source_unknown', path);
  };
  const checkKey = (key: unknown, path: string, seen: Set<string>) => {
    if (typeof key !== 'string' || !KEY.test(key) || key.length > TEMPLATE_LIMITS.keyLength) {
      add('key_invalid', path);
      return;
    }
    if (seen.has(key)) add('key_repeated', path);
    seen.add(key);
  };
  const checkLabel = (label: unknown, path: string) => {
    if (blank(label)) add('label_missing', path);
    else if ((label as string).length > TEMPLATE_LIMITS.labelLength) add('text_too_long', path);
  };
  const checkHelp = (help: unknown, path: string) => {
    if (typeof help === 'string' && help.length > TEMPLATE_LIMITS.helpLength)
      add('text_too_long', path);
  };

  const sectionKeys = new Set<string>();
  // Field keys are unique in the whole template: a filled document keeps a flat map of values.
  const fieldKeys = new Set<string>();
  sections.forEach((section, s) => {
    const at = `sections[${s}]`;
    checkKey(section.key, `${at}.key`, sectionKeys);
    checkLabel(section.title, `${at}.title`);
    checkHelp(section.help, `${at}.help`);
    checkSource(section.source, `${at}.source`);
    const fields: readonly TemplateField[] = Array.isArray(section.fields) ? section.fields : [];
    if (fields.length === 0) add('section_without_fields', `${at}.fields`);
    if (fields.length > TEMPLATE_LIMITS.fieldsPerSection) add('too_many_fields', `${at}.fields`);
    fields.forEach((field, f) => {
      const fat = `${at}.fields[${f}]`;
      checkKey(field.key, `${fat}.key`, fieldKeys);
      checkLabel(field.label, `${fat}.label`);
      checkHelp(field.help, `${fat}.help`);
      if (!(TEMPLATE_FIELD_TYPES as readonly string[]).includes(field.type)) {
        add('field_type_unknown', `${fat}.type`);
        return;
      }
      if (field.source !== undefined && field.source !== null && NOT_PREFILLED.includes(field.type))
        add('source_not_allowed', `${fat}.source`);
      else checkSource(field.source, `${fat}.source`);

      if (WITH_OPTIONS.includes(field.type)) {
        const opts: readonly string[] = field.options ?? [];
        if (opts.length < 2 || opts.length > TEMPLATE_LIMITS.options || opts.some(blank))
          add('options_missing', `${fat}.options`);
        else if (new Set(opts.map((o) => o.trim().toLowerCase())).size !== opts.length)
          add('options_repeated', `${fat}.options`);
      } else if (field.options !== undefined && field.options.length > 0) {
        add('options_not_allowed', `${fat}.options`);
      }

      if (field.type === 'table') {
        const cols: readonly TemplateColumn[] = field.columns ?? [];
        if (cols.length === 0 || cols.length > TEMPLATE_LIMITS.columns)
          add('columns_missing', `${fat}.columns`);
        const colKeys = new Set<string>();
        cols.forEach((col, c) => {
          if (typeof col.key !== 'string' || !KEY.test(col.key))
            add('key_invalid', `${fat}.columns[${c}].key`);
          else if (colKeys.has(col.key)) add('columns_repeated', `${fat}.columns[${c}].key`);
          colKeys.add(col.key);
          checkLabel(col.label, `${fat}.columns[${c}].label`);
        });
      } else if (field.columns !== undefined && field.columns.length > 0) {
        add('columns_not_allowed', `${fat}.columns`);
      }
    });
  });
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

const daysInMonth = (month: number): number =>
  // February with 29: a yearly deadline is a day of any year, the API moves it to the 28th.
  [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;

/** Whether the other choices of a version fit its scope: every problem. */
export function checkTemplateSettings(
  scope: DocumentTemplateScope,
  settings: TemplateSettings,
): TemplateCheck {
  const problems: TemplateProblem[] = [];
  const add = (code: TemplateProblemCode, path: string) => problems.push({ code, path });

  const filledBy = settings.filledBy ?? [];
  if (filledBy.length === 0) add('filler_missing', 'settings.filledBy');
  const allowed = [...(FILLERS_OF_SCOPE[scope] ?? []), ...FILLERS_OF_EVERY_SCOPE];
  filledBy.forEach((filler, i) => {
    const at = `settings.filledBy[${i}]`;
    if (!(TEMPLATE_FILLERS as readonly string[]).includes(filler)) add('filler_unknown', at);
    else if (!allowed.includes(filler)) add('filler_not_in_scope', at);
  });
  if (new Set(filledBy).size !== filledBy.length) add('repeated', 'settings.filledBy');

  const recipients = settings.recipients ?? [];
  if (recipients.length === 0) add('recipient_missing', 'settings.recipients');
  const seen = new Set<string>();
  recipients.forEach((recipient, i) => {
    const at = `settings.recipients[${i}]`;
    const known =
      (recipient.kind === 'office' &&
        (TEMPLATE_RECIPIENT_OFFICES as readonly string[]).includes(recipient.office)) ||
      (recipient.kind === 'role' && (ROLES as readonly string[]).includes(recipient.role));
    if (!known) {
      add('recipient_unknown', at);
      return;
    }
    const id =
      recipient.kind === 'office' ? `office:${recipient.office}` : `role:${recipient.role}`;
    if (seen.has(id)) add('repeated', at);
    seen.add(id);
  });

  const signatures = settings.signatures ?? [];
  signatures.forEach((signer, i) => {
    if (!(TEMPLATE_SIGNERS as readonly string[]).includes(signer))
      add('signer_unknown', `settings.signatures[${i}]`);
  });
  if (new Set(signatures).size !== signatures.length) add('repeated', 'settings.signatures');

  if (!(ACT_CHANNELS as readonly string[]).includes(settings.channel))
    add('channel_unknown', 'settings.channel');
  if (!(TEMPLATE_VISIBILITIES as readonly string[]).includes(settings.visibility))
    add('visibility_unknown', 'settings.visibility');
  // The albo publishes acts that are in the protocol (ALBO-4, DOC-5).
  if (settings.albo && !settings.protocol) add('albo_requires_protocol', 'settings.albo');

  const deadline = settings.deadline;
  const whole = (n: unknown): n is number => Number.isInteger(n);
  const deadlineOk =
    deadline?.kind === 'none' ||
    (deadline?.kind === 'yearly' &&
      whole(deadline.month) &&
      whole(deadline.day) &&
      deadline.day >= 1 &&
      deadline.day <= daysInMonth(deadline.month)) ||
    (deadline?.kind === 'days_before' &&
      whole(deadline.days) &&
      deadline.days >= 1 &&
      deadline.days <= 365);
  if (!deadlineOk) add('deadline_invalid', 'settings.deadline');

  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/** Where a template applies: school orders and years of course (empty = all). */
export function checkTemplateApplicability(input: {
  schoolOrders: readonly string[];
  classLevels: readonly number[];
}): TemplateCheck {
  const problems: TemplateProblem[] = [];
  input.schoolOrders.forEach((order, i) => {
    if (!(TEMPLATE_SCHOOL_ORDERS as readonly string[]).includes(order))
      problems.push({ code: 'school_order_unknown', path: `schoolOrders[${i}]` });
  });
  if (new Set(input.schoolOrders).size !== input.schoolOrders.length)
    problems.push({ code: 'repeated', path: 'schoolOrders' });
  input.classLevels.forEach((level, i) => {
    if (!Number.isInteger(level) || level < 1 || level > 5)
      problems.push({ code: 'class_level_invalid', path: `classLevels[${i}]` });
  });
  if (new Set(input.classLevels).size !== input.classLevels.length)
    problems.push({ code: 'repeated', path: 'classLevels' });
  return problems.length === 0 ? { ok: true } : { ok: false, problems };
}

/** Whether a template applies to a class (DOC-3, DOC-4 use it to pick who must fill it). */
export function templateApplies(
  template: {
    schoolOrders: readonly string[];
    courseIds: readonly string[];
    classLevels: readonly number[];
  },
  target: { schoolOrder: string | null; courseId: string | null; level: number | null },
): boolean {
  const fits = <T>(chosen: readonly T[], value: T | null) =>
    chosen.length === 0 || (value !== null && chosen.includes(value));
  return (
    fits(template.schoolOrders, target.schoolOrder) &&
    fits(template.courseIds, target.courseId) &&
    fits(template.classLevels, target.level)
  );
}

/** The fields of a definition, in order, with the section they belong to. */
export function templateFields(
  definition: TemplateDefinition,
): { section: string; field: TemplateField }[] {
  return definition.sections.flatMap((section) =>
    section.fields.map((field) => ({ section: section.key, field })),
  );
}
