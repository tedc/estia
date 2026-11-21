'use client';

import { ArrowClockwiseIcon, CloudArrowUpIcon } from '@phosphor-icons/react';
import { Dialog } from '@registro/ui/blocks';
import type { DriveConflictReason } from '../google-drive';

/**
 * A save to Drive was refused so as not to write over work done elsewhere (TOOL-17): the file
 * changed in the Drive (another computer, another tab) or is no longer there. Two clear ways out,
 * never a silent overwrite: reopen the Drive's file (the changes of this page are lost) or keep
 * this work as a new file in the Drive. The dialog is the accessible one of `packages/ui`.
 */
export function DriveConflictDialog({
  reason,
  name,
  busy,
  onReopen,
  onSaveAsNew,
  onClose,
}: {
  reason: DriveConflictReason;
  /** The name of the file in the Drive. */
  name: string;
  busy: boolean;
  onReopen: () => void;
  onSaveAsNew: () => void;
  onClose: () => void;
}) {
  const changed = reason === 'changed';
  return (
    <Dialog
      title={changed ? 'Il file nel Drive è cambiato' : 'Il file non c’è più nel Drive'}
      onClose={onClose}
    >
      <p role="alert">
        {changed
          ? `«${name}» è stato cambiato da un’altra parte (un altro computer o un’altra scheda?) dopo che l’hai aperto o salvato qui: non è stato sovrascritto.`
          : `«${name}» non c’è più nel Drive: forse è stato eliminato o è nel cestino. Niente è stato scritto.`}
      </p>
      <p>
        {changed
          ? 'Puoi riaprire il file del Drive, oppure tenere questo lavoro salvandolo come file nuovo accanto a quello.'
          : 'Puoi tenere questo lavoro salvandolo come file nuovo nel Drive.'}
      </p>
      <div className="tool-actions">
        {/* The safe way first: the dialog focuses its first button, and Enter must not drop work. */}
        <button type="button" className="btn accent" disabled={busy} onClick={onSaveAsNew}>
          <CloudArrowUpIcon size={16} aria-hidden="true" /> Salva come file nuovo nel Drive
        </button>
        {changed ? (
          <button type="button" className="btn line" disabled={busy} onClick={onReopen}>
            <ArrowClockwiseIcon size={16} aria-hidden="true" /> Riapri dal Drive (le modifiche di
            qui si perdono)
          </button>
        ) : null}
        <button type="button" className="btn ghost" onClick={onClose}>
          Annulla
        </button>
      </div>
    </Dialog>
  );
}
