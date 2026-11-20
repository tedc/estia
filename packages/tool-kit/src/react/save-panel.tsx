'use client';

import {
  CloudArrowDownIcon,
  CloudArrowUpIcon,
  DownloadSimpleIcon,
  FilePlusIcon,
  FolderOpenIcon,
  GoogleLogoIcon,
  SignOutIcon,
} from '@phosphor-icons/react';
import { Block, Dialog, Empty, Loading } from '@registro/ui/blocks';
import { useToast } from '@registro/ui/toast';
import { type ChangeEvent, useRef, useState } from 'react';
import { fileNameOf, serializeDocument } from '../document';
import {
  type DriveFile,
  type DriveToken,
  listDriveFiles,
  openDriveFile,
  saveToDrive,
  signInToDrive,
  signOutOfDrive,
} from '../google-drive';
import { useTool } from './tool';
import type { ToolDocumentState } from './use-tool-document';

const time = (d: Date) => d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
const day = (iso: string) =>
  new Date(iso).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });

/** Hands a text to the browser as a file to keep. */
function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The three ways to keep the work, the same in every tool: in the browser at every change, to a
 * file (JSON with its version), to the teacher's Google Drive if the deployment has a Google
 * client id. Says plainly what is not yet in a file.
 */
export function SavePanel<T>({ doc, title }: { doc: ToolDocumentState<T>; title: string }) {
  const tool = useTool();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [drive, setDrive] = useState<DriveToken | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveFile[] | null | 'closed'>('closed');
  const [busy, setBusy] = useState(false);
  const googleClientId = tool.config.googleClientId;

  function saveFile() {
    downloadText(fileNameOf(tool.kind, title), serializeDocument(doc.snapshot()));
    doc.markSaved('file');
    toast.ok('File salvato: lo trovi tra i download');
  }

  async function openFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!file) return;
    if (doc.unsaved && !window.confirm('Le modifiche non salvate su file andranno perse. Apro?'))
      return;
    const result = doc.open(await file.text(), { target: 'file' });
    if (result.ok)
      toast.ok(result.migrated ? 'File aperto e aggiornato alla versione nuova' : 'File aperto');
    else toast.error(new Error(result.message));
  }

  function startNew() {
    if (
      doc.unsaved &&
      !window.confirm('Le modifiche non salvate su file andranno perse. Ricomincio?')
    )
      return;
    doc.reset();
    toast.ok('Nuovo lavoro');
  }

  async function withDrive<R>(work: (token: DriveToken) => Promise<R>): Promise<R | null> {
    if (!googleClientId) return null;
    setBusy(true);
    try {
      const token =
        drive && drive.expiresAt > Date.now() + 30_000
          ? drive
          : await signInToDrive(googleClientId);
      setDrive(token);
      return await work(token);
    } catch (e) {
      toast.error(e);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function saveDrive() {
    const saved = await withDrive((token) =>
      saveToDrive(token, {
        tool: tool.kind,
        name: fileNameOf(tool.kind, title),
        content: serializeDocument(doc.snapshot()),
        fileId: doc.driveFileId,
      }),
    );
    if (!saved) return;
    doc.markSaved('drive', saved.id);
    toast.ok(`Salvato su Google Drive: ${saved.name}`);
  }

  async function browseDrive() {
    setDriveFiles(null);
    const files = await withDrive((token) => listDriveFiles(token, tool.kind));
    setDriveFiles(files ?? 'closed');
  }

  async function openFromDrive(file: DriveFile) {
    if (doc.unsaved && !window.confirm('Le modifiche non salvate su file andranno perse. Apro?'))
      return;
    const text = await withDrive((token) => openDriveFile(token, file.id));
    if (text === null) return;
    const result = doc.open(text, { target: 'drive', driveFileId: file.id });
    setDriveFiles('closed');
    if (result.ok) toast.ok(`Aperto da Google Drive: ${file.name}`);
    else toast.error(new Error(result.message));
  }

  async function leaveDrive() {
    if (drive) await signOutOfDrive(drive);
    setDrive(null);
    toast.ok('Uscito da Google: i file restano nel tuo Drive');
  }

  return (
    <Block title="Salvataggio" className="tool-save">
      <p role="status" className="tool-save-state">
        {doc.inBrowser
          ? 'Ogni modifica resta in questo browser.'
          : 'Il browser non tiene una copia (navigazione privata?): salva su file.'}{' '}
        {doc.lastSave
          ? `Salvato ${doc.lastSave.target === 'drive' ? 'su Google Drive' : 'su file'} alle ${time(doc.lastSave.at)}.`
          : null}
      </p>
      {doc.unsaved ? (
        <p className="callout tool-unsaved">
          Modifiche non salvate su file: salva su file{googleClientId ? ' o su Google Drive' : ''}{' '}
          per non perderle se il browser cancella i suoi dati.
        </p>
      ) : null}
      <div className="tool-actions">
        <button type="button" className="btn accent" onClick={saveFile}>
          <DownloadSimpleIcon size={16} aria-hidden="true" /> Salva su file
        </button>
        <button type="button" className="btn line" onClick={() => input.current?.click()}>
          <FolderOpenIcon size={16} aria-hidden="true" /> Apri un file
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void openFile(e)}
        />
        <button type="button" className="btn ghost" onClick={startNew}>
          <FilePlusIcon size={16} aria-hidden="true" /> Nuovo
        </button>
      </div>
      {googleClientId ? (
        <div className="tool-actions tool-drive">
          {drive ? (
            <>
              <button
                type="button"
                className="btn line"
                disabled={busy}
                onClick={() => void saveDrive()}
              >
                <CloudArrowUpIcon size={16} aria-hidden="true" /> Salva su Drive
              </button>
              <button
                type="button"
                className="btn line"
                disabled={busy}
                onClick={() => void browseDrive()}
              >
                <CloudArrowDownIcon size={16} aria-hidden="true" /> Apri da Drive
              </button>
              <button type="button" className="btn ghost" onClick={() => void leaveDrive()}>
                <SignOutIcon size={16} aria-hidden="true" /> Esci da Google
              </button>
            </>
          ) : (
            <button
              type="button"
              className="btn line"
              disabled={busy}
              onClick={() => void saveDrive()}
            >
              <GoogleLogoIcon size={16} aria-hidden="true" /> Entra con Google e salva su Drive
            </button>
          )}
        </div>
      ) : null}
      {driveFiles !== 'closed' ? (
        <Dialog title="Apri da Google Drive" onClose={() => setDriveFiles('closed')}>
          {driveFiles === null ? (
            <Loading text="Cerco i file nel tuo Drive…" rows={3} />
          ) : driveFiles.length === 0 ? (
            <Empty title="Nessun file di questo strumento nel tuo Drive.">
              Salva su Drive un lavoro: poi lo ritrovi qui.
            </Empty>
          ) : (
            <ul className="tool-files">
              {driveFiles.map((f) => (
                <li key={f.id}>
                  <button type="button" className="btn ghost" onClick={() => void openFromDrive(f)}>
                    {f.name}
                  </button>
                  <span className="muted">{day(f.modifiedTime)}</span>
                </li>
              ))}
            </ul>
          )}
        </Dialog>
      ) : null}
    </Block>
  );
}
