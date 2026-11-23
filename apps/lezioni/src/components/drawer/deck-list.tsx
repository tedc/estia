'use client';

import { Block, Dialog, Empty, ErrorNote, Loading } from '@registro/ui/blocks';
import { type ChangeEvent, type ReactNode, useId, useRef, useState } from 'react';
import { type DrawerDeck, filterDecks } from '../../drawer/drawer';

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

const slidesText = (n: number) => `${n} slide`;

/**
 * «Le tue lezioni» (LEZ-7 point 2): the teacher's presentations in the drawer of the register, with
 * title, folder, slides and last change; search; «Nuova lezione», «Apri un file», and for each one
 * «Apri», «Duplica», «Ritira» with a reason. The withdrawn ones are found again, never deleted.
 * The same gestures as the list of «Verifica» (TOOL-49).
 */
export function DeckList({
  decks,
  error,
  retry,
  where,
  notice,
  onNew,
  onOpen,
  onDuplicate,
  onWithdraw,
  onImport,
  loadWithdrawn,
}: {
  /** Null while loading. */
  decks: DrawerDeck[] | null;
  error: string | null;
  retry: () => void;
  /** Where the lessons are, in a sentence. */
  where: string;
  /** Above the list: a lesson left in the browser and not saved, to take up again. */
  notice?: ReactNode;
  onNew: () => void;
  onOpen: (deck: DrawerDeck) => void;
  onDuplicate: (deck: DrawerDeck) => void;
  onWithdraw: (deck: DrawerDeck, reason: string) => Promise<void>;
  onImport: (file: File) => void;
  loadWithdrawn: () => Promise<DrawerDeck[]>;
}) {
  const [words, setWords] = useState('');
  const [withdrawing, setWithdrawing] = useState<DrawerDeck | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const searchId = useId();
  const all = decks ?? [];
  const shown = filterDecks(all, words);

  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (file) onImport(file);
  }

  return (
    <div className="deck-list">
      <h1 className="tool-title">Le tue lezioni</h1>
      <div className="scrivi-actions">
        <button type="button" className="btn accent" onClick={onNew}>
          Nuova lezione
        </button>
        <button type="button" className="btn line" onClick={() => input.current?.click()}>
          Apri un file di lezione…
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
        title="Nel registro"
        hint={decks ? `${shown.length} di ${all.length}` : undefined}
        liveHint
      >
        <p className="muted">{where}</p>
        {all.length > 0 ? (
          <label className="field deck-search" htmlFor={searchId}>
            <span>Cerca</span>
            <input
              id={searchId}
              type="search"
              value={words}
              placeholder="Titolo o cartella"
              onChange={(e) => setWords(e.target.value)}
            />
          </label>
        ) : null}
        {error ? <ErrorNote error={error} retry={retry} /> : null}
        {decks === null && !error ? <Loading text="Apro le tue lezioni…" rows={3} /> : null}
        {decks && all.length === 0 ? (
          <Empty title="Ancora nessuna lezione nel registro.">
            Comincia con «Nuova lezione»: con «Salva» resta qui, a ogni salvataggio una versione.
          </Empty>
        ) : null}
        {decks && all.length > 0 && shown.length === 0 ? (
          <Empty title="Nessuna lezione con queste parole." />
        ) : null}
        {shown.length > 0 ? (
          <ul className="deck-items">
            {shown.map((d) => (
              <li key={d.id}>
                <div className="deck-what">
                  <strong>{d.title}</strong>
                  <span className="muted">
                    {[
                      d.folder?.replaceAll('/', ' › '),
                      slidesText(d.slides),
                      `versione ${d.version}`,
                      `modificata ${when(d.updatedAt)}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                <div className="scrivi-actions">
                  <button
                    type="button"
                    className="btn line small"
                    aria-label={`Apri «${d.title}»`}
                    onClick={() => onOpen(d)}
                  >
                    Apri
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label={`Duplica «${d.title}»`}
                    onClick={() => onDuplicate(d)}
                  >
                    Duplica
                  </button>
                  <button
                    type="button"
                    className="btn ghost small"
                    aria-label={`Ritira «${d.title}»`}
                    onClick={() => setWithdrawing(d)}
                  >
                    Ritira
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Block>
      <WithdrawnDecks load={loadWithdrawn} onDuplicate={onDuplicate} />
      {withdrawing ? (
        <WithdrawDialog
          deck={withdrawing}
          onWithdraw={onWithdraw}
          onClose={() => setWithdrawing(null)}
        />
      ) : null}
    </div>
  );
}

/** «Ritira»: a lesson is never deleted, it leaves the list with a reason (TOOL-48). */
function WithdrawDialog({
  deck,
  onWithdraw,
  onClose,
}: {
  deck: DrawerDeck;
  onWithdraw: (d: DrawerDeck, reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useId();
  const ok = reason.trim().length >= 3;

  async function confirm() {
    if (!ok || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onWithdraw(deck, reason.trim());
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Il registro non risponde.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Ritirare «${deck.title}»?`} onClose={onClose}>
      <p>
        Esce dall’elenco e non prende più versioni; non si cancella: la ritrovi in «Lezioni
        ritirate», in fondo all’elenco, e da lì ne puoi fare una copia.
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
      {error ? (
        <p className="callout" role="alert">
          {error}
        </p>
      ) : null}
      <div className="scrivi-actions">
        <button type="button" className="btn line" onClick={onClose}>
          Lascia com’è
        </button>
        <button
          type="button"
          className="btn danger"
          aria-disabled={!ok || busy || undefined}
          onClick={() => void confirm()}
        >
          Ritira la lezione
        </button>
      </div>
    </Dialog>
  );
}

/** «Lezioni ritirate»: shown on request, with reason and date; «Duplica» starts a new one. */
function WithdrawnDecks({
  load,
  onDuplicate,
}: {
  load: () => Promise<DrawerDeck[]>;
  onDuplicate: (deck: DrawerDeck) => void;
}) {
  const [open, setOpen] = useState(false);
  const [decks, setDecks] = useState<DrawerDeck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const regionId = useId();

  function fetchWithdrawn() {
    setError(null);
    setDecks(null);
    load()
      .then(setDecks)
      .catch((e: unknown) =>
        setError(e instanceof Error ? e.message : 'Il registro non risponde.'),
      );
  }

  return (
    <div className="deck-withdrawn">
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
        {open ? 'Nascondi le lezioni ritirate' : 'Lezioni ritirate'}
      </button>
      {open ? (
        <div id={regionId}>
          <Block title="Lezioni ritirate" hint={decks ? String(decks.length) : undefined}>
            {error ? <ErrorNote error={error} retry={fetchWithdrawn} /> : null}
            {decks === null && !error ? (
              <Loading text="Apro le lezioni ritirate…" rows={2} />
            ) : null}
            {decks && decks.length === 0 ? <Empty title="Nessuna lezione ritirata." /> : null}
            {decks && decks.length > 0 ? (
              <ul className="deck-items">
                {decks.map((d) => (
                  <li key={d.id}>
                    <div className="deck-what">
                      <strong>{d.title}</strong>
                      <span className="muted">
                        {[
                          d.withdrawal?.at ? `ritirata ${when(d.withdrawal.at)}` : 'ritirata',
                          d.withdrawal?.reason ? `motivo: ${d.withdrawal.reason}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <div className="scrivi-actions">
                      <button
                        type="button"
                        className="btn line small"
                        aria-label={`Duplica la lezione ritirata «${d.title}»`}
                        onClick={() => onDuplicate(d)}
                      >
                        Duplica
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
