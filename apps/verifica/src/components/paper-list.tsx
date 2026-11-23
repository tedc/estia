'use client';

import {
  CopyIcon,
  FilePlusIcon,
  FolderOpenIcon,
  PencilSimpleIcon,
  StackIcon,
  TrashIcon,
} from '@phosphor-icons/react';
import { Block, Dialog, Empty, ErrorNote, Loading } from '@registro/ui/blocks';
import { Checkbox, SelectField } from '@registro/ui/fields';
import { type ChangeEvent, type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { type DrawerPaper, filterPapers, foldersOf } from '../drawer';

const when = (iso: string) =>
  iso
    ? new Date(iso).toLocaleString('it-IT', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

/** A withdrawal refused until the teacher says a version is the paper of an assessment. */
export type WithdrawResult = 'done' | 'given';

/**
 * The list of the teacher's tests (TOOL-49): title, folder, class, exercises, last change; search
 * and filters; «Nuova prova», «Nuova prova da un modello», «Apri», «Duplica», «Ritira». The look
 * and the gestures of the old list (tools/verifiche, `Elenco.tsx`), with any source: inside the
 * register the drawer, alone (TOOL-18) the browser's archive.
 */
export function PaperList({
  papers,
  error,
  retry,
  classes,
  where,
  notice,
  onNew,
  onFromTemplate,
  onOpen,
  onDuplicate,
  onWithdraw,
  onImport,
  loadWithdrawn,
}: {
  /** Null while loading. */
  papers: DrawerPaper[] | null;
  error: string | null;
  retry: () => void;
  classes: readonly { id: string; name: string }[];
  /** Where the tests are, in a sentence. */
  where: string;
  /** Above the list: work left in the browser and not saved, to take up again. */
  notice?: ReactNode;
  onNew: () => void;
  onFromTemplate: (paper: DrawerPaper) => void;
  onOpen: (paper: DrawerPaper) => void;
  onDuplicate: (paper: DrawerPaper) => void;
  onWithdraw: (
    paper: DrawerPaper,
    reason: string,
    givenAcknowledged: boolean,
  ) => Promise<WithdrawResult>;
  onImport: (file: File) => void;
  /**
   * The withdrawn tests, to find one again (TOOL-48: withdrawn, never deleted). Each one can be
   * duplicated into a new test; a withdrawn one takes no new version.
   */
  loadWithdrawn?: () => Promise<DrawerPaper[]>;
}) {
  const [words, setWords] = useState('');
  const [folder, setFolder] = useState('');
  const [classGroupId, setClassGroupId] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [withdrawing, setWithdrawing] = useState<DrawerPaper | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const searchId = useId();

  const all = papers ?? [];
  const folders = useMemo(() => foldersOf(all), [all]);
  const templates = all.filter((p) => p.isTemplate);
  const shown = filterPapers(all, { words, folder, classGroupId });
  const className = (id: string | null) => classes.find((c) => c.id === id)?.name ?? null;
  const usedClasses = classes.filter((c) => all.some((p) => p.classGroupId === c.id));

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (file) onImport(file);
  }

  return (
    <div className="paper-list">
      <div className="v-bar">
        <button type="button" className="btn accent" onClick={onNew}>
          <FilePlusIcon size={16} aria-hidden="true" /> Nuova prova
        </button>
        {templates.length > 0 ? (
          <button type="button" className="btn line" onClick={() => setChoosing(true)}>
            <StackIcon size={16} aria-hidden="true" /> Nuova prova da un modello
          </button>
        ) : null}
        <button type="button" className="btn ghost" onClick={() => input.current?.click()}>
          <FolderOpenIcon size={16} aria-hidden="true" /> Apri un file
        </button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={pick}
        />
      </div>
      {notice}
      <Block
        title="Le tue prove"
        hint={papers ? `${shown.length} di ${all.length}` : undefined}
        liveHint
      >
        <p className="muted small-text">{where}</p>
        {all.length > 0 ? (
          <div className="pl-filters">
            <label className="field" htmlFor={searchId}>
              <span>Cerca</span>
              <input
                id={searchId}
                type="search"
                value={words}
                placeholder="Titolo o cartella"
                onChange={(e) => setWords(e.target.value)}
              />
            </label>
            {folders.length > 0 ? (
              <SelectField
                label="Cartella"
                value={folder || '*'}
                options={[
                  ['*', 'Tutte le cartelle'] as const,
                  ...folders.map((f) => [f, f.replaceAll('/', ' › ')] as const),
                  ['-', 'Senza cartella'] as const,
                ]}
                onChange={(v) => setFolder(v === '*' ? '' : v)}
              />
            ) : null}
            {usedClasses.length > 0 ? (
              <SelectField
                label="Classe"
                value={classGroupId || '*'}
                options={[
                  ['*', 'Tutte le classi'] as const,
                  ...usedClasses.map((c) => [c.id, c.name] as const),
                  ['-', 'Senza classe'] as const,
                ]}
                onChange={(v) => setClassGroupId(v === '*' ? '' : v)}
              />
            ) : null}
          </div>
        ) : null}
        {error ? <ErrorNote error={error} retry={retry} /> : null}
        {papers === null && !error ? <Loading text="Apro le tue prove…" rows={3} /> : null}
        {papers && all.length === 0 ? (
          <Empty title="Ancora nessuna prova nel registro.">
            Comincia con «Nuova prova»: con «Salva» resta qui, a ogni salvataggio una versione.
          </Empty>
        ) : null}
        {papers && all.length > 0 && shown.length === 0 ? (
          <Empty title="Nessuna prova con questi filtri." />
        ) : null}
        {shown.length > 0 ? (
          <ul className="pl-items">
            {shown.map((p) => (
              <li key={p.id}>
                <div className="pl-what">
                  <strong>{p.title}</strong>
                  <span className="muted">
                    {[
                      p.folder?.replaceAll('/', ' › '),
                      className(p.classGroupId),
                      p.isTemplate ? 'Modello' : null,
                      `${p.exercises} ${p.exercises === 1 ? 'esercizio' : 'esercizi'}`,
                      `modificata ${when(p.updatedAt)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <div className="tool-actions">
                  <button
                    type="button"
                    className="btn line small"
                    aria-label={`Apri «${p.title}»`}
                    onClick={() => onOpen(p)}
                  >
                    <PencilSimpleIcon size={16} aria-hidden="true" /> Apri
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label={`Duplica «${p.title}»`}
                    title="Una copia da modificare, con un altro ordine della fila B: l’originale resta com’è"
                    onClick={() => onDuplicate(p)}
                  >
                    <CopyIcon size={16} aria-hidden="true" /> Duplica
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label={`Ritira «${p.title}»`}
                    onClick={() => setWithdrawing(p)}
                  >
                    <TrashIcon size={16} aria-hidden="true" /> Ritira
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Block>
      {loadWithdrawn ? <WithdrawnPapers load={loadWithdrawn} onDuplicate={onDuplicate} /> : null}
      {choosing ? (
        <Dialog title="Nuova prova da un modello" onClose={() => setChoosing(false)}>
          <p>
            Una copia del modello, con un ordine nuovo delle opzioni e della fila B. Il modello
            resta com’è.
          </p>
          <ul className="tool-files">
            {templates.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  className="btn line"
                  onClick={() => {
                    setChoosing(false);
                    onFromTemplate(t);
                  }}
                >
                  {t.title}
                </button>
                <span className="muted">
                  {t.exercises} {t.exercises === 1 ? 'esercizio' : 'esercizi'}
                </span>
              </li>
            ))}
          </ul>
        </Dialog>
      ) : null}
      {withdrawing ? (
        <WithdrawDialog
          paper={withdrawing}
          onWithdraw={onWithdraw}
          onClose={() => setWithdrawing(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * «Ritira»: a test is never deleted, it leaves the list with a reason (TOOL-48). A version given
 * as an assessment's paper asks once more: the assessment keeps its paper.
 */
function WithdrawDialog({
  paper,
  onWithdraw,
  onClose,
}: {
  paper: DrawerPaper;
  onWithdraw: (p: DrawerPaper, reason: string, ack: boolean) => Promise<WithdrawResult>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [given, setGiven] = useState(false);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const ok = reason.trim().length >= 3 && (!given || ack);

  async function confirm() {
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await onWithdraw(paper, reason.trim(), ack);
      if (result === 'given') setGiven(true);
      else onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Il registro non risponde.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Ritirare «${paper.title}»?`} onClose={onClose}>
      <p>
        Esce dall’elenco e non prende più versioni; non si cancella: la ritrovi in «Prove ritirate»,
        in fondo all’elenco, e da lì ne puoi fare una copia.
      </p>
      <label className="field" htmlFor={id}>
        <span>Perché la ritiri (obbligatorio)</span>
        <textarea
          id={id}
          rows={2}
          value={reason}
          maxLength={500}
          aria-describedby={`${id}-hint`}
          onChange={(e) => setReason(e.target.value)}
        />
        <small id={`${id}-hint`} className="muted">
          Almeno tre lettere: resta con il ritiro, con la data.
        </small>
      </label>
      {given ? (
        <div role="alert" className="callout">
          <p>Una versione di questa prova è la prova di una verifica in agenda: lì resta.</p>
          <Checkbox checked={ack} onChange={setAck}>
            Lo so: ritirala dall’elenco lo stesso
          </Checkbox>
        </div>
      ) : null}
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      <div className="tool-actions">
        <button type="button" className="btn line" onClick={onClose}>
          Lascia com’è
        </button>
        <button
          type="button"
          className="btn danger"
          aria-disabled={!ok || busy || undefined}
          onClick={() => void confirm()}
        >
          Ritira la prova
        </button>
      </div>
    </Dialog>
  );
}

/**
 * «Prove ritirate»: shown on request, read from the register each time. A withdrawn test keeps
 * its reason and date; «Duplica» makes a new test from it, the withdrawn one stays as it was.
 */
function WithdrawnPapers({
  load,
  onDuplicate,
}: {
  load: () => Promise<DrawerPaper[]>;
  onDuplicate: (paper: DrawerPaper) => void;
}) {
  const [open, setOpen] = useState(false);
  const [papers, setPapers] = useState<DrawerPaper[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const regionId = useId();

  function fetchWithdrawn() {
    setError(null);
    setPapers(null);
    load()
      .then(setPapers)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Il registro non risponde.'),
      );
  }

  return (
    <div className="pl-withdrawn">
      <button
        type="button"
        className="btn ghost"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => {
          if (!open) fetchWithdrawn();
          setOpen(!open);
        }}
      >
        <TrashIcon size={16} aria-hidden="true" />{' '}
        {open ? 'Nascondi le prove ritirate' : 'Prove ritirate'}
      </button>
      {open ? (
        <div id={regionId}>
          <Block title="Prove ritirate" hint={papers ? String(papers.length) : undefined}>
            {error ? <ErrorNote error={error} retry={fetchWithdrawn} /> : null}
            {papers === null && !error ? <Loading text="Apro le prove ritirate…" rows={2} /> : null}
            {papers && papers.length === 0 ? <Empty title="Nessuna prova ritirata." /> : null}
            {papers && papers.length > 0 ? (
              <ul className="pl-items">
                {papers.map((p) => (
                  <li key={p.id}>
                    <div className="pl-what">
                      <strong>{p.title}</strong>
                      <span className="muted">
                        {[
                          p.withdrawal?.at ? `ritirata ${when(p.withdrawal.at)}` : 'ritirata',
                          p.withdrawal?.reason ? `motivo: ${p.withdrawal.reason}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <div className="tool-actions">
                      <button
                        type="button"
                        className="btn line small"
                        aria-label={`Duplica la prova ritirata «${p.title}»`}
                        onClick={() => onDuplicate(p)}
                      >
                        <CopyIcon size={16} aria-hidden="true" /> Duplica
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </Block>
        </div>
      ) : null}
    </div>
  );
}
