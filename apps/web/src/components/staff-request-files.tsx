'use client';

import { PaperclipIcon } from '@phosphor-icons/react';
import type { StaffRequest } from '@registro/contracts';
import { formatInstant } from '@/lib/format';
import { fileOf, listAttachments, uploadAttachment } from './attachments';
import { useSession } from './session';
import { useToast } from './toast';
import { Dialog, Empty, ErrorNote, Loading } from './ui';
import { useLoad } from './use-load';

/** The button that opens the files of a request of the personnel desk. */
export function StaffRequestFilesButton({
  request,
  onOpen,
}: {
  request: StaffRequest;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className="btn small ghost"
      aria-label={`Allegati della domanda ${request.protocolSignature}`}
      onClick={onOpen}
    >
      <PaperclipIcon aria-hidden="true" /> Allegati
    </button>
  );
}

/**
 * The files of a request of the personnel desk (PERS-2): a self-certification, a certificate.
 * Reserved as the request: the API lets read only the applicant and who decides, and attach only
 * the applicant while the request waits for the decision.
 */
export function StaffRequestFilesDialog({
  request,
  mayAttach,
  onClose,
}: {
  request: StaffRequest;
  mayAttach: boolean;
  onClose: () => void;
}) {
  const { call, download } = useSession();
  const toast = useToast();
  const { data, error, reload } = useLoad(
    () => listAttachments(call, 'staff_request', request.id),
    [call, request.id],
  );
  const files = data?.filter((f) => !f.cancellation) ?? [];

  return (
    <Dialog title={`Allegati della domanda ${request.protocolSignature}`} onClose={onClose}>
      {error ? (
        <ErrorNote error={error} retry={reload} />
      ) : !data ? (
        <Loading />
      ) : files.length === 0 ? (
        <Empty title="Nessun allegato.">
          {mayAttach
            ? 'Allega qui sotto un’autocertificazione o un certificato, se la domanda lo chiede.'
            : 'Chi ha scritto la domanda non ha allegato file.'}
        </Empty>
      ) : (
        <ul className="todo-list">
          {files.map((f) => (
            <li key={f.id} className="todo">
              <div className="what">
                {f.filename}
                <small>
                  {Math.max(1, Math.round(f.sizeBytes / 1024))} kB, {formatInstant(f.uploadedAt)}
                </small>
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
      {mayAttach ? (
        <form
          className="form"
          style={{ marginTop: 12 }}
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const file = fileOf(new FormData(form));
            if (!file) return;
            const ok = await toast.run(
              () => uploadAttachment(call, 'staff_request', request.id, file),
              'File allegato',
            );
            if (ok) {
              form.reset();
              void reload();
            }
          }}
        >
          <label className="field">
            File da allegare (PDF o immagine)
            <input type="file" name="file" required />
          </label>
          <p className="label">
            Il file resta riservato come la domanda: lo vedono solo chi la decide e tu.
          </p>
          <button type="submit" className="btn accent" style={{ width: 'fit-content' }}>
            Allega
          </button>
        </form>
      ) : null}
    </Dialog>
  );
}
