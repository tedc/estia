'use client';

import {
  type Adhesions,
  PaperAdhesionsResultSchema,
  PaperReadsResultSchema,
  type Receipts,
} from '@registro/contracts';
import { useState } from 'react';
import { fileOf, listAttachments, uploadAttachment } from '@/components/attachments';
import { Checkbox, SelectField } from '@/components/fields';
import { useSession } from '@/components/session';
import { useToast } from '@/components/toast';
import { ErrorNote, Loading } from '@/components/ui';
import { useLoad } from '@/components/use-load';
import { ADHESION_CHOICE_LABELS, formatInstant, plural } from '@/lib/format';

const SKIP_REASONS: Record<string, string> = {
  already_read: 'ha già preso visione nel registro',
  already_marked: 'era già segnato',
};

/**
 * «Firmato sul foglio» (HYB-3): the office ticks who signed the paper sheet of the circular and
 * records them together. Who acknowledged in the register is not in the list: they do not sign.
 */
export function PaperReadsForm({
  id,
  missing,
  onRecorded,
}: {
  id: string;
  missing: Receipts['missing'];
  onRecorded: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  const [picked, setPicked] = useState<string[]>([]);
  if (missing.length === 0) return null;
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (picked.length === 0) return;
        try {
          const r = await call(`/communications/${id}/paper-reads`, {
            method: 'POST',
            body: { userIds: picked },
            schema: PaperReadsResultSchema,
          });
          const skipped = r.skipped
            .map((x) => SKIP_REASONS[x.reason] ?? x.reason)
            .filter((v, i, all) => all.indexOf(v) === i);
          toast.ok(
            `Firmato sul foglio: ${plural(r.recorded.length, 'persona', 'persone')}${skipped.length ? ` (${r.skipped.length} non segnate: ${skipped.join(', ')})` : ''}`,
          );
          setPicked([]);
          onRecorded();
        } catch (err) {
          toast.error(err);
        }
      }}
    >
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="label" style={{ fontWeight: 600, marginBottom: 6 }}>
          Hanno firmato il foglio
        </legend>
        <ul className="plain stack tight" style={{ maxHeight: 240, overflowY: 'auto' }}>
          {missing.map((m) => (
            <li key={m.userId}>
              <Checkbox
                checked={picked.includes(m.userId)}
                onChange={(on) =>
                  setPicked((p) => (on ? [...p, m.userId] : p.filter((x) => x !== m.userId)))
                }
              >
                {m.displayName}
              </Checkbox>
            </li>
          ))}
        </ul>
      </fieldset>
      <button
        type="submit"
        className="btn line"
        style={{ width: 'fit-content' }}
        disabled={picked.length === 0}
      >
        Segna «firmato sul foglio»{picked.length ? ` (${picked.length})` : ''}
      </button>
    </form>
  );
}

/** Who is recorded as signed on paper, each with «Annulla» (a reason, never deleted). */
export function PaperReadsList({
  recipients,
  onCancel,
}: {
  recipients: Receipts['recipients'];
  onCancel: (userId: string, name: string) => void;
}) {
  const onPaper = recipients.filter((r) => r.where === 'paper' && r.paperRecord);
  if (onPaper.length === 0) return null;
  return (
    <>
      <h3 className="label" style={{ fontWeight: 600 }}>
        Firmato sul foglio ({onPaper.length})
      </h3>
      <ul className="plain todo-list" style={{ maxHeight: 220, overflowY: 'auto' }}>
        {onPaper.map((r) => (
          <li key={r.userId} className="todo">
            <div className="what">
              {r.displayName}
              <small>
                Registrato il {r.paperRecord ? formatInstant(r.paperRecord.recordedAt) : ''}
              </small>
            </div>
            <button
              type="button"
              className="btn small ghost"
              aria-label={`Annulla «firmato sul foglio» di ${r.displayName}`}
              onClick={() => onCancel(r.userId, r.displayName)}
            >
              Annulla
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/** An adhesion collected on the paper sheet: added, never edited; the latest answer counts. */
export function PaperAdhesionForm({
  id,
  data,
  choices,
  onRecorded,
}: {
  id: string;
  data: Adhesions;
  choices: readonly string[];
  onRecorded: () => void;
}) {
  const { call } = useSession();
  const toast = useToast();
  if (data.channel === 'register') return null;
  return (
    <form
      className="form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        const userId = String(f.get('userId') ?? '');
        const choice = String(f.get('choice') ?? '');
        if (!userId || !choice) return;
        const ok = await toast.run(
          () =>
            call(`/communications/${id}/paper-adhesions`, {
              method: 'POST',
              body: { answers: [{ userId, choice }] },
              schema: PaperAdhesionsResultSchema,
            }),
          'Adesione dal foglio registrata',
        );
        if (ok) onRecorded();
      }}
    >
      <h3 className="label" style={{ fontWeight: 600 }}>
        Registra una dichiarazione dal foglio
      </h3>
      <div className="form-row">
        <SelectField
          label="Persona"
          name="userId"
          defaultValue={data.recipients[0]?.userId ?? ''}
          options={data.recipients.map((r) => [r.userId, r.displayName] as const)}
        />
        <SelectField
          label="Dichiarazione"
          name="choice"
          defaultValue={choices[0] ?? ''}
          options={choices.map((c) => [c, ADHESION_CHOICE_LABELS[c] ?? c] as const)}
        />
      </div>
      <button type="submit" className="btn line" style={{ width: 'fit-content' }}>
        Registra
      </button>
      <p className="label">
        Si aggiunge alle altre, come nel registro: vale l’ultima dichiarazione di ognuno.
      </p>
    </form>
  );
}

/** The signed sheet of the circular, scanned (optional), attached to it for the office. */
export function SheetScan({ id }: { id: string }) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    async () => (await listAttachments(call, 'circular_sheet', id)).filter((f) => !f.cancellation),
    [call, id],
  );
  return (
    <div className="stack">
      <h3 className="label" style={{ fontWeight: 600 }}>
        Foglio firmato (facoltativo)
      </h3>
      {error ? <ErrorNote error={error} retry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading rows={1} />
        )
      ) : (
        <>
          {data.length === 0 ? (
            <p className="empty">Nessuna scansione allegata.</p>
          ) : (
            <ul className="plain todo-list">
              {data.map((f) => (
                <li key={f.id} className="todo">
                  <div className="what">
                    {f.filename}
                    <small>{formatInstant(f.uploadedAt)}</small>
                  </div>
                  <button
                    type="button"
                    className="btn small line"
                    aria-label={`Scarica ${f.filename}`}
                    onClick={() =>
                      void toast.run(
                        () => download(`/attachments/${f.id}/content`, f.filename),
                        'File scaricato',
                      )
                    }
                  >
                    Scarica
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const file = fileOf(new FormData(form));
              if (!file) return;
              const ok = await toast.run(
                () => uploadAttachment(call, 'circular_sheet', id, file),
                'Foglio allegato',
              );
              if (ok) {
                form.reset();
                void reload();
              }
            }}
          >
            <label className="field">
              Scansione del foglio firmato (PDF o immagine)
              <input type="file" name="file" required />
            </label>
            <button type="submit" className="btn line" style={{ width: 'fit-content' }}>
              Allega
            </button>
          </form>
        </>
      )}
    </div>
  );
}
