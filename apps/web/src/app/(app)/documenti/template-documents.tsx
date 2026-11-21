'use client';

import {
  CreatedResponseSchema,
  type DocumentSummary,
  DocumentSummarySchema,
  DocumentTemplateSchema,
  DocumentTemplateSummarySchema,
  type SchoolDocument,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Checkbox, DateField, SelectField } from '@/components/fields';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { DOCUMENT_STATUS_LABELS, formatInstant } from '@/lib/format';

const TONE: Record<string, string> = { draft: 'amber', submitted: 'accent', approved: 'green' };

type Value = string | number | string[] | Record<string, string>[] | null;
type Values = Record<string, Value>;

interface Field {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  help?: string | null;
  options?: string[];
  columns?: { key: string; label: string }[];
}
interface Section {
  key: string;
  title: string;
  help?: string | null;
  fields: Field[];
}

const SCOPE_LABELS: Record<string, string> = {
  teaching: 'per cattedra',
  class: 'per classe',
  person: 'per persona',
  school: 'della scuola',
};

/** The objects the person may open a document on, by the scope of the template. */
function useObjects() {
  const { me, directory, myClasses, className, subjectName } = useSession();
  return (scope: string): { id: string | null; label: string }[] => {
    if (scope === 'teaching')
      return (directory?.teachings ?? [])
        .filter((t) => t.teacherId === me.user.id)
        .map((t) => ({
          id: t.id,
          label: `${className(t.classGroupId)}, ${subjectName(t.subjectId)}`,
        }));
    if (scope === 'class') return myClasses.map((c) => ({ id: c.id, label: c.name }));
    if (scope === 'person') return [{ id: me.user.id, label: 'Per me' }];
    if (scope === 'school') return [{ id: null, label: 'Per la scuola' }];
    return [];
  };
}

const statusLabel = (doc: DocumentSummary) =>
  doc.cancellation ? 'Annullato' : (DOCUMENT_STATUS_LABELS[doc.status] ?? doc.status);

const statusTag = (doc: DocumentSummary) =>
  doc.cancellation ? (
    <span className="tag">Annullato</span>
  ) : (
    <span className={`tag ${TONE[doc.status] ?? ''}`}>{DOCUMENT_STATUS_LABELS[doc.status]}</span>
  );

/**
 * The documents of the school's templates (DOC-3): for each template in use that applies to the
 * person, the documents they may read and, on each object they may fill, «Compila».
 */
export function TemplateDocuments({
  onOpen,
  changes,
}: {
  onOpen: (id: string) => void;
  /** Changes when a document changes elsewhere on the page: the list reloads. */
  changes: number;
}) {
  const { call, className, personName } = useSession();
  const toast = useToast();
  const objectsOf = useObjects();
  const { data, error, reload } = useLoad(
    async () => ({
      templates: await call('/document-templates?status=active', {
        schema: z.array(DocumentTemplateSummarySchema),
      }),
      documents: await call('/documents', { schema: z.array(DocumentSummarySchema) }),
    }),
    [call, changes],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  const templates = data.templates.filter((t) => SCOPE_LABELS[t.scope]);
  if (templates.length === 0) return null;
  const objectName = (doc: DocumentSummary) =>
    doc.scope === 'person'
      ? personName(doc.objectId ?? '')
      : doc.classGroupId
        ? className(doc.classGroupId)
        : 'Scuola';

  async function open(templateId: string, objectId: string | null) {
    let id = '';
    const ok = await toast.run(async () => {
      id = (
        await call('/documents', {
          method: 'POST',
          schema: CreatedResponseSchema,
          body: { kind: 'custom', templateId, ...(objectId ? { objectId } : {}) },
        })
      ).id;
    }, 'Bozza preparata con i dati del registro');
    if (ok) {
      void reload();
      onOpen(id);
    }
  }

  return (
    <Block title="Dai modelli della scuola" hint="Compilati nel registro, in versioni">
      {templates.map((t) => {
        const docs = data.documents.filter((d) => d.templateId === t.id);
        const standing = (objectId: string | null) =>
          docs.find((d) => d.objectId === objectId && !d.cancellation);
        const free = objectsOf(t.scope).filter((o) => !standing(o.id));
        return (
          <section key={t.id} style={{ marginTop: 12 }} aria-labelledby={`tpl-${t.id}`}>
            <h3 id={`tpl-${t.id}`} className="label">
              {t.name} <small>({SCOPE_LABELS[t.scope]})</small>
            </h3>
            {t.description ? <p className="label">{t.description}</p> : null}
            <ul className="plain todo-list">
              {docs.map((d) => (
                <li key={d.id} className="todo">
                  <div className="what">
                    {objectName(d)}
                    {d.cancellation ? (
                      <small>Annullato: {d.cancellation.reason}</small>
                    ) : d.submittedAt ? (
                      <small>consegnato il {formatInstant(d.submittedAt)}</small>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="btn small ghost"
                    aria-label={`Apri: ${t.name}, ${objectName(d)}, ${statusLabel(d)}`}
                    onClick={() => onOpen(d.id)}
                  >
                    {statusTag(d)}
                  </button>
                </li>
              ))}
              {free.map((o) => (
                <li key={o.id ?? 'school'} className="todo">
                  <div className="what">{o.label}</div>
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Compila: ${t.name}, ${o.label}`}
                    onClick={() => void open(t.id, o.id)}
                  >
                    Compila
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </Block>
  );
}

const emptyOf = (field: Field): Value =>
  field.type === 'multi_choice' || field.type === 'table'
    ? []
    : field.type === 'text' || field.type === 'long_text'
      ? ''
      : null;

/** One field of the template, as the person fills it. */
function FieldInput({
  field,
  value,
  editable,
  onChange,
}: {
  field: Field;
  value: Value;
  editable: boolean;
  onChange: (value: Value) => void;
}) {
  const id = `field-${field.key}`;
  const label = `${field.label}${field.required ? ' (obbligatorio)' : ''}`;
  const help = field.help ? <small className="label">{field.help}</small> : null;
  switch (field.type) {
    case 'long_text':
      return (
        <label className="field" htmlFor={id}>
          {label}
          {help}
          <textarea
            id={id}
            value={typeof value === 'string' ? value : ''}
            readOnly={!editable}
            onChange={(e) => onChange(e.target.value)}
            style={{ minHeight: 120, fontSize: 16, lineHeight: 1.6 }}
          />
        </label>
      );
    case 'number':
      return (
        <label className="field" htmlFor={id}>
          {label}
          {help}
          <input
            id={id}
            type="number"
            value={typeof value === 'number' ? value : ''}
            readOnly={!editable}
            onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
          />
        </label>
      );
    case 'date':
      return (
        <DateField
          label={label}
          hint={field.help ?? undefined}
          value={typeof value === 'string' ? value : null}
          disabled={!editable}
          onChange={(iso) => onChange(iso)}
        />
      );
    case 'choice':
      return (
        <SelectField
          label={label}
          hint={field.help ?? undefined}
          placeholder="—"
          options={(field.options ?? []).map((o) => [o, o] as [string, string])}
          value={typeof value === 'string' && value !== '' ? value : null}
          disabled={!editable}
          onChange={(v) => onChange(v)}
        />
      );
    case 'multi_choice': {
      const chosen = Array.isArray(value) ? (value as string[]) : [];
      return (
        <fieldset className="field">
          <legend>{label}</legend>
          {help}
          {(field.options ?? []).map((o) => (
            <Checkbox
              key={o}
              checked={chosen.includes(o)}
              disabled={!editable}
              onChange={(checked) =>
                onChange(checked ? [...chosen, o] : chosen.filter((c) => c !== o))
              }
            >
              {o}
            </Checkbox>
          ))}
        </fieldset>
      );
    }
    case 'table': {
      const rows = Array.isArray(value) ? (value as Record<string, string>[]) : [];
      const columns = field.columns ?? [];
      return (
        <fieldset className="field">
          <legend>{label}</legend>
          {help}
          <table className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col">
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, r) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id, only a position.
                <tr key={r}>
                  {columns.map((c) => (
                    <td key={c.key}>
                      <input
                        aria-label={`${c.label}, riga ${r + 1}`}
                        value={row[c.key] ?? ''}
                        readOnly={!editable}
                        onChange={(e) =>
                          onChange(
                            rows.map((x, i) => (i === r ? { ...x, [c.key]: e.target.value } : x)),
                          )
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {editable ? (
            <button
              type="button"
              className="btn small line"
              onClick={() =>
                onChange([...rows, Object.fromEntries(columns.map((c) => [c.key, '']))])
              }
            >
              Aggiungi una riga a «{field.label}»
            </button>
          ) : null}
        </fieldset>
      );
    }
    case 'signature':
      return (
        <p className="label">
          {field.label}: si firma lungo il percorso del documento, non si scrive qui.
        </p>
      );
    case 'attachment':
      return (
        <p className="label">
          {field.label}: {value ? 'allegato presente.' : 'si allega dagli allegati del documento.'}
        </p>
      );
    default:
      return (
        <label className="field" htmlFor={id}>
          {label}
          {help}
          <input
            id={id}
            value={typeof value === 'string' ? value : ''}
            readOnly={!editable}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      );
  }
}

/**
 * A document of a template: its fields, prefilled by the register and changed by hand; each save
 * is a new version. Handed in, approved by the presidenza or sent back; cancelled with a reason.
 */
export function FilledDocumentEditor({
  doc,
  reload,
  onClose,
  onChanged,
}: {
  doc: SchoolDocument;
  reload: () => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { call, personName, can } = useSession();
  const toast = useToast();
  const [values, setValues] = useState<Values>({});
  const [dialog, setDialog] = useState<'return' | 'cancel' | null>(null);
  const template = useLoad(
    () => call(`/document-templates/${doc.templateId}`, { schema: DocumentTemplateSchema }),
    [call, doc.templateId],
  );
  const latest = [...doc.versions].sort((a, b) => b.version - a.version)[0] ?? null;
  const saved = JSON.stringify(latest?.values ?? {});
  useEffect(() => setValues(JSON.parse(saved) as Values), [saved]);

  async function act(path: string, done: string, body: unknown = {}) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) {
      reload();
      onChanged();
    }
  }

  if (template.error) return <ErrorNote error={template.error} retry={template.reload} />;
  if (!template.data) return <Loading />;
  const version = template.data.versions.find((v) => v.version === doc.templateVersion);
  const sections = (version?.definition.sections ?? []) as unknown as Section[];
  const editable = doc.status === 'draft' && !doc.cancellation;
  const changed = JSON.stringify(values) !== saved;
  const id = doc.id;

  return (
    <Block
      title={template.data.name}
      hint={`${doc.cancellation ? 'Annullato' : DOCUMENT_STATUS_LABELS[doc.status]}${latest ? `, versione ${latest.version} di ${personName(latest.createdBy)} (${formatInstant(latest.createdAt)})` : ''}`}
      action={
        <button type="button" className="btn small ghost" onClick={onClose}>
          Chiudi
        </button>
      }
    >
      {doc.cancellation ? (
        <p className="callout" style={{ marginTop: 12 }}>
          Annullato da {personName(doc.cancellation.cancelledBy)} il{' '}
          {formatInstant(doc.cancellation.cancelledAt)}: {doc.cancellation.reason}
        </p>
      ) : null}
      {doc.returnReason && doc.status === 'draft' ? (
        <p className="callout" style={{ marginTop: 12 }}>
          Restituito da correggere: {doc.returnReason}
        </p>
      ) : null}
      <form
        className="form"
        style={{ marginTop: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          void act(`/documents/${id}/versions`, 'Nuova versione salvata', { values });
        }}
      >
        {sections.map((section) => (
          <fieldset key={section.key} className="field">
            <legend>{section.title}</legend>
            {section.help ? <p className="label">{section.help}</p> : null}
            {section.fields.map((field) => (
              <FieldInput
                key={field.key}
                field={field}
                value={values[field.key] ?? emptyOf(field)}
                editable={editable}
                onChange={(value) => setValues((v) => ({ ...v, [field.key]: value }))}
              />
            ))}
          </fieldset>
        ))}
        <div className="actions" style={{ marginTop: 10 }}>
          {editable ? (
            <>
              <button type="submit" className="btn" disabled={!changed}>
                Salva una nuova versione
              </button>
              <button
                type="button"
                className="btn accent"
                disabled={changed}
                title={changed ? 'Salva prima le modifiche' : undefined}
                onClick={() => void act(`/documents/${id}/submit`, 'Documento consegnato')}
              >
                Consegna
              </button>
            </>
          ) : null}
          {doc.status === 'submitted' && !doc.cancellation && can.presidenza ? (
            <>
              <button
                type="button"
                className="btn accent"
                onClick={() => void act(`/documents/${id}/approve`, 'Documento approvato')}
              >
                Approva
              </button>
              <button type="button" className="btn line" onClick={() => setDialog('return')}>
                Restituisci da correggere
              </button>
            </>
          ) : null}
          {doc.status !== 'approved' && !doc.cancellation ? (
            <button type="button" className="btn line" onClick={() => setDialog('cancel')}>
              Annulla il documento
            </button>
          ) : null}
        </div>
      </form>
      {doc.versions.length > 1 ? (
        <p className="label" style={{ marginTop: 10 }}>
          {doc.versions.length} versioni: le precedenti restano nello storico.
        </p>
      ) : null}
      {dialog === 'return' ? (
        <CancelDialog
          title="Restituisci da correggere"
          hint="Torna in bozza: chi l’ha scritto legge il motivo e consegna di nuovo."
          confirm="Restituisci"
          label="Che cosa cambiare"
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            setDialog(null);
            await act(`/documents/${id}/return`, 'Documento restituito', { reason });
          }}
        />
      ) : null}
      {dialog === 'cancel' ? (
        <CancelDialog
          title="Annulla il documento"
          hint="Il documento resta visibile come annullato, con il motivo; se ne può compilare uno nuovo."
          confirm="Annulla il documento"
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            setDialog(null);
            await act(`/documents/${id}/cancel`, 'Documento annullato', { reason });
          }}
        />
      ) : null}
    </Block>
  );
}
