'use client';

import { ArrowLeftIcon, DownloadSimpleIcon, FloppyDiskIcon } from '@phosphor-icons/react';
import { Block, Dialog } from '@registro/ui/blocks';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { useId } from 'react';

const time = (d: Date) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** What the panel lets the teacher say of the test, beside the sheet. */
export interface PanelDescription {
  folder: string;
  classGroupId: string | null;
  isTemplate: boolean;
}

const NO_CLASS = '-';

/**
 * Saving inside the register (TOOL-49): «Salva» (also ⌘S or Ctrl+S) makes a new version in the
 * teacher's drawer; the browser keeps a copy only of what is not saved yet. No Drive and no
 * «Salva su file»: «Scarica» is an export, the file for whoever takes it to the tool alone.
 */
export function DrawerPanel({
  unsaved,
  version,
  savedAt,
  description,
  classes,
  busy,
  onDescribe,
  onSave,
  onDownload,
  onBack,
}: {
  /** Changes not yet in the drawer (the browser's copy holds them). */
  unsaved: boolean;
  /** The version of the drawer the work is based on; null for a test never saved. */
  version: number | null;
  /** The last save in this page. */
  savedAt: Date | null;
  description: PanelDescription;
  classes: readonly { id: string; name: string }[];
  busy: boolean;
  onDescribe: (d: PanelDescription) => void;
  onSave: () => void;
  onDownload: () => void;
  onBack: () => void;
}) {
  const folderId = useId();
  return (
    <Block title="Nel registro" className="tool-save">
      <p role="status" className="tool-save-state">
        {version === null
          ? 'Prova nuova: con «Salva» entra tra le tue prove del registro.'
          : `Versione ${version} nel registro.`}{' '}
        {savedAt ? `Salvata alle ${time(savedAt)}.` : null}
      </p>
      {unsaved ? (
        <p className="callout tool-unsaved">
          Modifiche non salvate nel registro: restano solo in questo browser finché non premi
          «Salva».
        </p>
      ) : null}
      <div className="tool-actions">
        <button
          type="button"
          className="btn accent"
          aria-disabled={busy || undefined}
          aria-keyshortcuts="Meta+S Control+S"
          onClick={() => (busy ? undefined : onSave())}
        >
          <FloppyDiskIcon size={16} aria-hidden="true" /> Salva
        </button>
        <button type="button" className="btn line" onClick={onDownload}>
          <DownloadSimpleIcon size={16} aria-hidden="true" /> Scarica
        </button>
        <button type="button" className="btn ghost" onClick={onBack}>
          <ArrowLeftIcon size={16} aria-hidden="true" /> Le tue prove
        </button>
      </div>
      <p className="muted small-text">
        «Scarica» dà il file della prova, da aprire nello strumento da solo; riaperto qui torna a
        questa prova. ⌘S o Ctrl+S salva.
      </p>
      <label className="field" htmlFor={folderId}>
        <span>Cartella</span>
        <input
          id={folderId}
          value={description.folder}
          placeholder="Seconde/Frazioni"
          maxLength={700}
          onChange={(e) => onDescribe({ ...description, folder: e.target.value })}
        />
      </label>
      {classes.length > 0 ? (
        <SelectField
          label="Classe"
          value={description.classGroupId ?? NO_CLASS}
          options={[
            [NO_CLASS, 'Nessuna classe'] as const,
            ...classes.map((c) => [c.id, c.name] as const),
          ]}
          onChange={(v) => onDescribe({ ...description, classGroupId: v === NO_CLASS ? null : v })}
        />
      ) : null}
      <Checkbox
        checked={description.isTemplate}
        onChange={(isTemplate) => onDescribe({ ...description, isTemplate })}
      >
        È un modello (per fare prove nuove)
      </Checkbox>
    </Block>
  );
}

/**
 * A save refused because a newer version was saved meanwhile (another tab, another computer):
 * nothing was written over. The safe choice comes first, so Invio pressed by habit keeps the
 * work of this page.
 */
export function VersionConflictDialog({
  message,
  busy,
  onReopen,
  onSaveAsNew,
  onClose,
}: {
  message: string;
  busy: boolean;
  onReopen: () => void;
  onSaveAsNew: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="La prova è cambiata nel registro" onClose={onClose}>
      <p role="alert">{message}</p>
      <p>La versione nel registro non è stata sovrascritta. Che cosa fai?</p>
      <div className="tool-actions">
        <button
          type="button"
          className="btn accent"
          aria-disabled={busy || undefined}
          onClick={() => (busy ? undefined : onSaveAsNew())}
        >
          Salva come prova nuova
        </button>
        <button
          type="button"
          className="btn line"
          aria-disabled={busy || undefined}
          onClick={() => (busy ? undefined : onReopen())}
        >
          Riapri l’ultima versione (le modifiche di qui si perdono)
        </button>
      </div>
    </Dialog>
  );
}
