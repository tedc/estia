'use client';

import { FilePdfIcon } from '@phosphor-icons/react';
import type { Attachment } from '@registro/contracts';
import { formatInstant } from '@/lib/format';
import { fileOf, listAttachments, uploadAttachment } from './attachments';
import { useSession } from './session';
import { useToast } from './toast';
import { ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

/**
 * The scan of a signed paper sheet (HYB-11, like SUB-7), optional: the files attached to the act,
 * and, for who may attach, a field to add one. `open` makes the act to attach to when it does not
 * exist yet (the day's sheet is made on the first upload) and answers its id.
 */
export function PaperScan({
  ownerKind,
  ownerId,
  open,
  canAttach,
  label = 'Scansione del foglio firmato (PDF o immagine)',
  onAttached,
}: {
  ownerKind: Attachment['ownerKind'];
  ownerId: string | null;
  open?: () => Promise<string>;
  canAttach: boolean;
  label?: string;
  onAttached?: () => void;
}) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    async () =>
      ownerId
        ? (await listAttachments(call, ownerKind, ownerId)).filter((f) => !f.cancellation)
        : [],
    [call, ownerKind, ownerId],
  );
  if (error) return <ErrorNote error={error} retry={reload} />;
  if (!data) return <Loading rows={1} />;
  return (
    <div className="stack tight" style={{ marginTop: 12 }}>
      {data.length === 0 ? (
        <p className="label">Nessuna scansione allegata.</p>
      ) : (
        <ul className="plain todo-list">
          {data.map((f) => (
            <li key={f.id} className="todo">
              <FilePdfIcon size={18} aria-hidden="true" />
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
      {canAttach ? (
        <form
          className="form no-print"
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const file = fileOf(new FormData(form));
            if (!file) return;
            const ok = await toast.run(async () => {
              const id = ownerId ?? (open ? await open() : null);
              if (!id) throw new Error('Non c’è un atto a cui allegare la scansione.');
              await uploadAttachment(call, ownerKind, id, file);
            }, 'Scansione allegata');
            if (ok) {
              form.reset();
              void reload();
              onAttached?.();
            }
          }}
        >
          <label className="field">
            {label}
            <input type="file" name="file" required />
          </label>
          <button type="submit" className="btn small line" style={{ width: 'fit-content' }}>
            Allega
          </button>
        </form>
      ) : null}
    </div>
  );
}
