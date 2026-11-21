'use client';

import {
  CreatedResponseSchema,
  DocumentSchema,
  type DocumentSummary,
  DocumentSummarySchema,
} from '@registro/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { CancelDialog } from '@/components/register/hours-table';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { Block, Empty, ErrorNote, Loading, PageHead, Scroll } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { DOCUMENT_KIND_LABELS, DOCUMENT_STATUS_LABELS, formatInstant } from '@/lib/format';
import { MyDeliveries } from './my-deliveries';
import { FilledDocumentEditor, TemplateDocuments } from './template-documents';

const POST_KINDS = ['work_plan', 'taught_programme', 'final_report'] as const;
const TONE: Record<string, string> = { draft: 'amber', submitted: 'accent', approved: 'green' };

type Target = { kind: DocumentSummary['kind']; teachingId?: string; classGroupId: string };

/**
 * The teacher's documents of each teaching post: work plan, programme taught (drafted from the
 * signed lessons), final report; the coordinator's document of 15 May. Each is written in
 * versions, handed in, approved or sent back with what to change.
 */
export default function DocumentsPage() {
  const { call, me, can, directory, subjectName, className, myClasses } = useSession();
  const [open, setOpen] = useState<string | null>(null);
  // Bumped when the open document changes, so the list of the templates' documents reloads too.
  const [changes, setChanges] = useState(0);
  const myPosts = (directory?.teachings ?? []).filter((t) => t.teacherId === me.user.id);
  const classIds = can.office
    ? myClasses.map((c) => c.id)
    : [...new Set(myPosts.map((t) => t.classGroupId))];
  const { data, error, reload } = useLoad(async () => {
    const lists = await Promise.all(
      classIds.map((id) =>
        call(`/classes/${id}/documents`, { schema: z.array(DocumentSummarySchema) }).catch(
          () => [],
        ),
      ),
    );
    return lists.flat();
  }, [call, classIds.join()]);

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data || !directory) return <Loading />;
  const find = (t: Target) =>
    data.find(
      (d) =>
        d.kind === t.kind &&
        !d.cancellation &&
        (t.teachingId ? d.teachingId === t.teachingId : d.classGroupId === t.classGroupId),
    ) ?? null;
  const posts = myPosts.sort(
    (a, b) =>
      className(a.classGroupId).localeCompare(className(b.classGroupId), 'it') ||
      subjectName(a.subjectId).localeCompare(subjectName(b.subjectId), 'it'),
  );
  // The office and the presidenza see every document of the year handed in.
  const toApprove = can.office
    ? data.filter((d) => d.status === 'submitted' && !d.cancellation)
    : [];

  return (
    <>
      <PageHead
        title={can.teacher ? 'I miei documenti' : 'Documenti dei docenti'}
        subtitle="Piano di lavoro, programma svolto, relazione finale, documento del 15 maggio e i modelli della scuola, in versioni"
      />
      {can.member ? <MyDeliveries onOpen={setOpen} changes={changes} /> : null}
      {toApprove.length > 0 ? (
        <Block title="Consegnati, da approvare" hint={`${toApprove.length}`}>
          <ul className="plain todo-list">
            {toApprove.map((d) => (
              <li key={d.id} className="todo">
                <div className="what">
                  {DOCUMENT_KIND_LABELS[d.kind]}, {className(d.classGroupId ?? '')}
                  {d.teachingId ? (
                    <small>
                      {subjectName(
                        directory.teachings.find((t) => t.id === d.teachingId)?.subjectId ?? '',
                      )}
                      {d.submittedAt ? `, consegnato il ${formatInstant(d.submittedAt)}` : ''}
                    </small>
                  ) : null}
                </div>
                <button type="button" className="btn small line" onClick={() => setOpen(d.id)}>
                  Apri
                </button>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      {posts.length === 0 && !can.office ? (
        <Empty title="Nessuna cattedra.">
          I documenti si scrivono per ogni cattedra: la segreteria le assegna in «Classi e
          cattedre».
        </Empty>
      ) : null}
      {posts.length > 0 ? (
        <Block title="Per cattedra">
          <Scroll>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Cattedra</th>
                  {POST_KINDS.map((k) => (
                    <th key={k} scope="col">
                      {DOCUMENT_KIND_LABELS[k]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {posts.map((t) => (
                  <tr key={t.id}>
                    <th scope="row">
                      {className(t.classGroupId)}
                      <div className="label">{subjectName(t.subjectId)}</div>
                    </th>
                    {POST_KINDS.map((k) => (
                      <td key={k}>
                        <DocCell
                          target={{ kind: k, teachingId: t.id, classGroupId: t.classGroupId }}
                          doc={find({ kind: k, teachingId: t.id, classGroupId: t.classGroupId })}
                          label={`${DOCUMENT_KIND_LABELS[k]}, ${className(t.classGroupId)} ${subjectName(t.subjectId)}`}
                          onOpen={setOpen}
                          onCreated={() => void reload()}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Scroll>
        </Block>
      ) : null}
      {can.coordinator || can.office ? (
        <Block
          title="Documento del 15 maggio"
          hint="Per le quinte: lo scrive il coordinatore, lo approva il consiglio"
        >
          <ul className="plain todo-list">
            {(can.office
              ? myClasses
              : myClasses.filter((c) => posts.some((p) => p.classGroupId === c.id))
            )
              .filter((c) => c.level === 5)
              .map((c) => (
                <li key={c.id} className="todo">
                  <div className="what">{c.name}</div>
                  <DocCell
                    target={{ kind: 'may_15_document', classGroupId: c.id }}
                    doc={find({ kind: 'may_15_document', classGroupId: c.id })}
                    label={`Documento del 15 maggio, ${c.name}`}
                    onOpen={setOpen}
                    onCreated={() => void reload()}
                  />
                </li>
              ))}
          </ul>
          {myClasses.every((c) => c.level !== 5) ? (
            <p className="empty">Nessuna quinta tra le tue classi.</p>
          ) : null}
        </Block>
      ) : null}
      {can.member ? <TemplateDocuments onOpen={setOpen} changes={changes} /> : null}
      {open ? (
        <DocumentEditor
          key={open}
          id={open}
          onClose={() => setOpen(null)}
          onChanged={() => {
            void reload();
            setChanges((n) => n + 1);
          }}
        />
      ) : null}
    </>
  );
}

/** A document of the table: its state, or «Comincia» to create the first draft. */
function DocCell({
  target,
  doc,
  label,
  onOpen,
  onCreated,
}: {
  target: Target;
  doc: DocumentSummary | null;
  label: string;
  onOpen: (id: string) => void;
  onCreated: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  if (doc)
    return (
      <button
        type="button"
        className="btn small ghost"
        aria-label={`Apri: ${label}, ${DOCUMENT_STATUS_LABELS[doc.status]}`}
        onClick={() => onOpen(doc.id)}
      >
        <span className={`tag ${TONE[doc.status] ?? ''}`}>
          {DOCUMENT_STATUS_LABELS[doc.status]}
        </span>
      </button>
    );
  return (
    <button
      type="button"
      className="btn small line"
      aria-label={`Comincia: ${label}`}
      onClick={async () => {
        let id = '';
        const ok = await toast.run(
          async () => {
            id = (
              await call('/documents', {
                method: 'POST',
                schema: CreatedResponseSchema,
                body: target,
              })
            ).id;
          },
          target.kind === 'taught_programme'
            ? 'Bozza preparata dagli argomenti firmati'
            : 'Bozza creata',
        );
        if (ok) {
          onCreated();
          onOpen(id);
        }
      }}
    >
      Comincia
    </button>
  );
}

function DocumentEditor({
  id,
  onClose,
  onChanged,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { call, className, personName, can } = useSession();
  const toast = useToast();
  const [text, setText] = useState('');
  const [returning, setReturning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const { data, error, reload } = useLoad(
    () => call(`/documents/${id}`, { schema: DocumentSchema }),
    [call, id],
  );
  const latest = data ? [...data.versions].sort((a, b) => b.version - a.version)[0] : null;
  useEffect(() => setText(latest?.body ?? ''), [latest?.body]);

  async function act(path: string, done: string, body: unknown = {}) {
    if (await toast.run(() => call(path, { method: 'POST', body }), done)) {
      void reload();
      onChanged();
    }
  }

  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading />;
  if (data.kind === 'custom')
    return (
      <FilledDocumentEditor
        doc={data}
        reload={() => void reload()}
        onClose={onClose}
        onChanged={onChanged}
      />
    );
  const editable = data.status === 'draft' && !data.cancellation;
  const changed = text.trim() !== (latest?.body ?? '').trim();

  return (
    <Block
      title={`${DOCUMENT_KIND_LABELS[data.kind]}, ${className(data.classGroupId ?? '')}`}
      hint={`${data.cancellation ? 'Annullato' : DOCUMENT_STATUS_LABELS[data.status]}${latest ? `, versione ${latest.version} di ${personName(latest.createdBy)} (${formatInstant(latest.createdAt)})` : ''}`}
      action={
        <button type="button" className="btn small ghost" onClick={onClose}>
          Chiudi
        </button>
      }
    >
      {data.cancellation ? (
        <p className="callout" style={{ marginTop: 12 }}>
          Annullato da {personName(data.cancellation.cancelledBy)} il{' '}
          {formatInstant(data.cancellation.cancelledAt)}: {data.cancellation.reason}
        </p>
      ) : null}
      {data.returnReason && data.status === 'draft' && !data.cancellation ? (
        <p className="callout" style={{ marginTop: 12 }}>
          Restituito da correggere: {data.returnReason}
        </p>
      ) : null}
      <label className="field" style={{ marginTop: 12 }}>
        Testo
        <textarea
          value={text}
          readOnly={!editable}
          onChange={(e) => setText(e.target.value)}
          style={{ minHeight: 320, fontSize: 16, lineHeight: 1.6 }}
        />
      </label>
      <div className="actions" style={{ marginTop: 10 }}>
        {editable ? (
          <>
            <button
              type="button"
              className="btn"
              disabled={!changed || !text.trim()}
              onClick={() =>
                void act(`/documents/${id}/versions`, 'Nuova versione salvata', {
                  body: text.trim(),
                })
              }
            >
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
        {data.status === 'submitted' &&
        !data.cancellation &&
        (can.presidenza || can.coordinator) ? (
          <>
            <button
              type="button"
              className="btn accent"
              onClick={() => void act(`/documents/${id}/approve`, 'Documento approvato')}
            >
              Approva
            </button>
            <button type="button" className="btn line" onClick={() => setReturning(true)}>
              Restituisci da correggere
            </button>
          </>
        ) : null}
        {data.status !== 'approved' && !data.cancellation ? (
          <button type="button" className="btn line" onClick={() => setCancelling(true)}>
            Annulla il documento
          </button>
        ) : null}
      </div>
      {cancelling ? (
        <CancelDialog
          title="Annulla il documento"
          hint="Il documento resta visibile come annullato, con il motivo; se ne può cominciare uno nuovo."
          confirm="Annulla il documento"
          onClose={() => setCancelling(false)}
          onConfirm={async (reason) => {
            setCancelling(false);
            await act(`/documents/${id}/cancel`, 'Documento annullato', { reason });
          }}
        />
      ) : null}
      {data.versions.length > 1 ? (
        <p className="label" style={{ marginTop: 10 }}>
          {data.versions.length} versioni: le precedenti restano nello storico.
        </p>
      ) : null}
      {returning ? (
        <CancelDialog
          title="Restituisci da correggere"
          hint="Torna in bozza: chi l’ha scritto legge il motivo e consegna di nuovo."
          confirm="Restituisci"
          label="Che cosa cambiare"
          onClose={() => setReturning(false)}
          onConfirm={async (reason) => {
            setReturning(false);
            await act(`/documents/${id}/return`, 'Documento restituito', { reason });
          }}
        />
      ) : null}
    </Block>
  );
}
