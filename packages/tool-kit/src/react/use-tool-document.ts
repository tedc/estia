'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type BrowserStorage,
  type DocumentSpec,
  loadFromBrowser,
  type ReadResult,
  readDocument,
  saveToBrowser,
  type ToolDocument,
  wrapDocument,
} from '../document';

/** Where the work was last saved: a file, the Drive, the register's drawer (TOOL-49). */
export type SaveTarget = 'file' | 'drive' | 'register';

/** The Drive file this work is in, at the version it was opened or saved at. */
export interface DriveLink {
  id: string;
  version: string;
}

export interface ToolDocumentState<T> {
  data: T;
  /** False until the browser's copy has been read: do not draw the work before. */
  ready: boolean;
  /** Changes since the last save to a file or to Drive (the browser's copy does not count). */
  unsaved: boolean;
  /**
   * Changes made in this page and not saved to a file or Drive: leaving would keep them only in
   * the browser, so the browser asks first (useUnsavedWarning).
   */
  changedInPage: boolean;
  /** Whether the browser keeps a copy (it may refuse: private browsing, full storage). */
  inBrowser: boolean;
  /** The last save to a file or to Drive, if any in this page. */
  lastSave: { target: SaveTarget; at: Date } | null;
  /** The Drive file this work is in, so the next save goes to the same file. */
  driveFileId: string | null;
  /**
   * The Drive's version of that file when it was opened or saved here: a save checks it first,
   * so it never writes over a change made elsewhere (TOOL-17).
   */
  driveVersion: string | null;
  update: (next: T | ((current: T) => T)) => void;
  /** The envelope to write to a file or to Drive now. */
  snapshot: () => ToolDocument<T>;
  markSaved: (target: SaveTarget, drive?: DriveLink) => void;
  /** Opens a file's text: replaces the work if it can be read, says why if not. */
  open: (text: string, from: { target: SaveTarget; drive?: DriveLink }) => ReadResult<T>;
  /** A new empty work; the browser's copy is replaced too. */
  reset: () => void;
}

function localStore(): BrowserStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The work of a tool, saved in the browser at every change, with what is not yet in a file or in
 * Drive: the same for every tool. The browser's copy is a safety net, the file is the work.
 */
export function useToolDocument<T>(
  spec: DocumentSpec<T>,
  storage: BrowserStorage | null = localStore(),
): ToolDocumentState<T> {
  const [data, setData] = useState<T>(spec.empty);
  const [ready, setReady] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const [changedInPage, setChangedInPage] = useState(false);
  const [inBrowser, setInBrowser] = useState(false);
  const [lastSave, setLastSave] = useState<ToolDocumentState<T>['lastSave']>(null);
  const [driveLink, setDriveLink] = useState<DriveLink | null>(null);
  const specRef = useRef(spec);
  specRef.current = spec;

  // The copy of the browser, once, after the first paint (the static page has none).
  useEffect(() => {
    const saved = storage ? loadFromBrowser(storage, specRef.current) : null;
    if (saved?.ok) {
      setData(saved.document.data);
      // A copy only in the browser has never been saved elsewhere, as far as we know.
      setUnsaved(true);
    }
    setReady(true);
  }, [storage]);

  useEffect(() => {
    if (!ready || !storage) return;
    setInBrowser(saveToBrowser(storage, wrapDocument(specRef.current, data)));
  }, [data, ready, storage]);

  const update = useCallback((next: T | ((current: T) => T)) => {
    setData(next);
    setUnsaved(true);
    setChangedInPage(true);
  }, []);

  const snapshot = useCallback(() => wrapDocument(specRef.current, data), [data]);

  const markSaved = useCallback((target: SaveTarget, drive?: DriveLink) => {
    setUnsaved(false);
    setChangedInPage(false);
    setLastSave({ target, at: new Date() });
    if (drive) setDriveLink(drive);
  }, []);

  const open = useCallback((text: string, from: { target: SaveTarget; drive?: DriveLink }) => {
    const result = readDocument(specRef.current, text);
    if (result.ok) {
      setData(result.document.data);
      // A file of an older version opens migrated: saving it again writes the new version.
      setUnsaved(result.migrated);
      setChangedInPage(result.migrated);
      setLastSave(null);
      setDriveLink(from.target === 'drive' ? (from.drive ?? null) : null);
    }
    return result;
  }, []);

  const reset = useCallback(() => {
    setData(specRef.current.empty());
    setUnsaved(false);
    setChangedInPage(false);
    setLastSave(null);
    setDriveLink(null);
  }, []);

  return {
    data,
    ready,
    unsaved,
    changedInPage,
    inBrowser,
    lastSave,
    driveFileId: driveLink?.id ?? null,
    driveVersion: driveLink?.version ?? null,
    update,
    snapshot,
    markSaved,
    open,
    reset,
  };
}

/** The browser asks before closing or reloading a page with work not saved to a file. */
export function useUnsavedWarning(unsaved: boolean): void {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show their own text only when returnValue is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}
