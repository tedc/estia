'use client';

import { Block } from '@registro/ui/blocks';

const time = (d: Date) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/**
 * Saving inside the register (LEZ-7 point 3): «Salva» (also ⌘S or Ctrl+S) makes a version in the
 * teacher's drawer; the browser keeps every change in between. No Drive and no «Salva su file»:
 * «Scarica» is an export, the file with `deckId` and `basedOn` that comes back to this lesson.
 */
export function DrawerSide({
  unsaved,
  version,
  savedAt,
  mergedWith,
  busy,
  onSave,
  onDownload,
  onBack,
}: {
  /** Changes not yet in the drawer (the browser's copy holds them). */
  unsaved: boolean;
  /** The version the page is based on; null for a lesson never saved. */
  version: number | null;
  savedAt: Date | null;
  /** The last save was merged with this version, saved meanwhile. */
  mergedWith: number | null;
  busy: boolean;
  onSave: () => void;
  onDownload: () => void;
  onBack: () => void;
}) {
  return (
    <Block title="Nel registro" className="tool-save">
      <p role="status" className="tool-save-state">
        {version === null
          ? 'Lezione nuova: con «Salva» entra tra le tue lezioni del registro.'
          : `Versione ${version} nel registro.`}{' '}
        {savedAt ? `Salvata alle ${time(savedAt)}.` : null}{' '}
        {mergedWith !== null ? `Unita con la versione ${mergedWith}, salvata nel frattempo.` : null}
      </p>
      {unsaved ? (
        <p className="callout tool-unsaved">
          Modifiche non salvate nel registro: restano in questo browser finché non premi «Salva».
        </p>
      ) : null}
      <div className="scrivi-actions">
        <button
          type="button"
          className="btn accent"
          aria-disabled={busy || undefined}
          aria-keyshortcuts="Meta+S Control+S"
          onClick={() => (busy ? undefined : onSave())}
        >
          Salva
        </button>
        <button type="button" className="btn line" onClick={onDownload}>
          Scarica
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          Le tue lezioni
        </button>
      </div>
      <p className="muted">
        Ogni «Salva» è una versione: le vecchie restano. «Scarica» dà il file della lezione, da
        aprire nello strumento da solo o da dare a un agente; riaperto qui torna a questa lezione e
        si unisce slide per slide. ⌘S o Ctrl+S salva.
      </p>
    </Block>
  );
}
