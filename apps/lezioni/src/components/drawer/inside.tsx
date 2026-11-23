'use client';

import type { LessonDeck, MergeChoice } from '@registro/lesson-deck';
import { fileNameOf, serializeDocument, sessionClient } from '@registro/tool-kit';
import { type ToolDocumentState, ToolWorkspace } from '@registro/tool-kit/react';
import { useToast } from '@registro/ui/toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type DeckGateway,
  type DrawerDeck,
  hasWork,
  initialChoices,
  markOf,
  type PendingMerge,
  resolvedDeck,
  SAVED_MARK_KEY,
  saveDeck,
  sessionDecks,
  titleOfDeck,
} from '../../drawer/drawer';
import { lessonFile, readLessonText } from '../../editor/lesson-file';
import { sessionApiUrl } from '../../tool';
import { Editor } from '../editor/editor';
import { DeckList } from './deck-list';
import { DrawerSide } from './drawer-side';
import { MergeDialog } from './merge-dialog';

/** The tool inside the register: the school and the teacher's drawer. */
export interface Inside {
  school: string;
  drawer: DeckGateway;
}

export type Where =
  | { status: 'probing' }
  | { status: 'alone' }
  | { status: 'inside'; inside: Inside };

/**
 * Whether «Lezioni» runs inside the register: published with `NEXT_PUBLIC_REGISTER_SESSION_API_URL`
 * and a session answering `GET /me/school`. Without the address it is alone at once; with it and no
 * session, alone after the question (the tool works as before).
 */
export function useInside(url: string | null = sessionApiUrl): Where {
  const [where, setWhere] = useState<Where>(url ? { status: 'probing' } : { status: 'alone' });
  useEffect(() => {
    if (!url) return;
    let live = true;
    sessionClient(url)
      .get('/me/school')
      .then((answer) => {
        if (!live) return;
        if (!answer.ok) return setWhere({ status: 'alone' });
        const client = sessionClient(url, answer.data.schoolId);
        setWhere({
          status: 'inside',
          inside: { school: answer.data.schoolName, drawer: sessionDecks(client) },
        });
      })
      .catch(() => live && setWhere({ status: 'alone' }));
    return () => {
      live = false;
    };
  }, [url]);
  return where;
}

const marks = new WeakMap<object, string>();
/** The fingerprint of a deck, once per object: the deck changes as a new object. */
function markOfDeck(deck: LessonDeck): string {
  let mark = marks.get(deck);
  if (mark === undefined) {
    mark = markOf(deck);
    marks.set(deck, mark);
  }
  return mark;
}

function readMark(): string | null {
  try {
    return window.localStorage.getItem(SAVED_MARK_KEY);
  } catch {
    return null;
  }
}

function writeMark(mark: string): void {
  try {
    window.localStorage.setItem(SAVED_MARK_KEY, mark);
  } catch {
    // Private browsing: the copy is then always said to be unsaved, the safe side.
  }
}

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

const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Il registro non risponde.');
const LOSS = 'Le modifiche non salvate nel registro andranno perse. Continuo?';

/** Without the origin: a lesson that is not in this drawer becomes a new one when saved. */
const withoutOrigin = (deck: LessonDeck): LessonDeck => {
  const { deckId: _id, basedOn: _version, ...rest } = deck;
  return rest;
};

/**
 * «Scrivi» inside the register (LEZ-7): it opens on the teacher's lessons in the drawer; «Salva»
 * makes a version there; a version saved meanwhile is merged slide by slide, and when the same
 * field changed on both sides the teacher chooses field by field. The browser's copy keeps every
 * change in between, and only that.
 */
export function InsideScrivi({ inside }: { inside: Inside }) {
  const toast = useToast();
  const { drawer } = inside;
  const [screen, setScreen] = useState<'list' | 'work'>('list');
  const [decks, setDecks] = useState<DrawerDeck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The title the drawer has for the open lesson: renamed when the lesson's title changes. */
  const [knownTitle, setKnownTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [mergedWith, setMergedWith] = useState<number | null>(null);
  const [pending, setPending] = useState<PendingMerge | null>(null);
  const [choices, setChoices] = useState<Record<string, MergeChoice>>({});
  const [mark, setMark] = useState<string | null>(null);
  const docRef = useRef<ToolDocumentState<LessonDeck> | null>(null);
  const running = useRef(false);

  const load = useCallback(() => {
    setError(null);
    setDecks(null);
    drawer
      .decks()
      .then(setDecks)
      .catch((e: unknown) => setError(messageOf(e)));
  }, [drawer]);
  useEffect(load, [load]);
  useEffect(() => setMark(readMark()), []);

  const dirty = (doc: ToolDocumentState<LessonDeck>) =>
    doc.ready && hasWork(doc.data) && markOfDeck(doc.data) !== mark;

  function remember(deck: LessonDeck) {
    const m = markOf(deck);
    setMark(m);
    writeMark(m);
  }

  function opened(doc: ToolDocumentState<LessonDeck>, deck: LessonDeck, title: string | null) {
    doc.update(deck);
    doc.markSaved('register');
    remember(deck);
    setKnownTitle(title);
    setSavedAt(null);
    setMergedWith(null);
    setPending(null);
    setScreen('work');
  }

  async function openDeck(doc: ToolDocumentState<LessonDeck>, item: DrawerDeck) {
    try {
      opened(doc, await drawer.open(item.id), item.title);
    } catch (e) {
      toast.error(e);
    }
  }

  /**
   * «Salva» (and ⌘S): a version of the drawer. A change made while the save was on its way stays
   * marked as not saved; a merge the register made comes into the page.
   */
  async function save(doc: ToolDocumentState<LessonDeck>, deck: LessonDeck = doc.data) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      const outcome = await saveDeck(drawer, deck);
      if (outcome.kind === 'conflict') {
        setPending(outcome.pending);
        setChoices(initialChoices(outcome.pending.conflicts));
        return;
      }
      const now = docRef.current?.data ?? deck;
      const untouched = markOfDeck(now) === markOfDeck(deck);
      if (untouched) {
        doc.update(outcome.deck);
        doc.markSaved('register');
        remember(outcome.deck);
      } else {
        // Changed meanwhile: the page keeps its work; after a merge it stays on the version it
        // started from, so the next save merges again and loses nothing of either side.
        doc.update((d) => ({
          ...d,
          deckId: outcome.deck.deckId,
          basedOn: outcome.mergedWith !== null ? d.basedOn : outcome.deck.basedOn,
        }));
      }
      const title = titleOfDeck(deck);
      if (!outcome.created && knownTitle !== null && knownTitle !== title && outcome.deck.deckId)
        await drawer.rename(outcome.deck.deckId, title);
      setKnownTitle(title);
      setSavedAt(new Date());
      setMergedWith(outcome.mergedWith);
      setPending(null);
      toast.ok(
        outcome.created
          ? 'Salvata tra le tue lezioni del registro.'
          : outcome.same
            ? 'Nessuna modifica da salvare: nel registro c’è già questa versione.'
            : outcome.mergedWith !== null
              ? `Salvata la versione ${outcome.version}: unita con la versione ${outcome.mergedWith}, salvata nel frattempo.`
              : `Salvata la versione ${outcome.version} nel registro.`,
      );
    } catch (e) {
      toast.error(e);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  /** The teacher answered every field: the merge with those choices is saved on the newest version. */
  async function resolve(doc: ToolDocumentState<LessonDeck>) {
    if (!pending) return;
    const deck = resolvedDeck(pending, choices);
    doc.update(deck);
    setPending(null);
    await save(doc, deck);
  }

  // ⌘S or Ctrl+S saves in the register while a lesson is open (always with a modifier: 2.1.4).
  useEffect(() => {
    if (screen !== 'work') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (docRef.current) void save(docRef.current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function newDeck(doc: ToolDocumentState<LessonDeck>) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    doc.reset();
    setKnownTitle(null);
    setSavedAt(null);
    setMergedWith(null);
    setScreen('work');
  }

  async function copyOf(doc: ToolDocumentState<LessonDeck>, item: DrawerDeck) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    const title = `${item.title} (copia)`;
    try {
      const copy = await drawer.duplicate(item.id, title);
      opened(doc, await drawer.open(copy.id), title);
      toast.ok(`«${title}»: una copia nuova. L’originale resta com’è.`);
    } catch (e) {
      toast.error(e);
    }
  }

  async function withdraw(doc: ToolDocumentState<LessonDeck>, item: DrawerDeck, reason: string) {
    await drawer.withdraw(item.id, reason);
    if (doc.data.deckId === item.id) doc.reset();
    toast.ok(`«${item.title}» ritirata: non è cancellata, resta tra le ritirate.`);
    load();
  }

  /** A file (the tool's, an agent's, arthistory's): back to its lesson if it is in this drawer. */
  function adopt(deck: LessonDeck): { deck: LessonDeck; item: DrawerDeck | null } {
    const item = deck.deckId ? (decks?.find((d) => d.id === deck.deckId) ?? null) : null;
    return { deck: item ? deck : withoutOrigin(deck), item };
  }

  async function importFile(doc: ToolDocumentState<LessonDeck>, file: File) {
    if (dirty(doc) && !window.confirm(LOSS)) return;
    const read = readLessonText(await file.text());
    if (!read.ok) {
      toast.error(new Error(`«${file.name}» non si apre: ${read.error}`));
      return;
    }
    const { deck, item } = adopt(read.deck);
    // Not in the register yet: marked as changed, so leaving the page asks first.
    doc.update(deck);
    setKnownTitle(item?.title ?? null);
    setSavedAt(null);
    setMergedWith(null);
    setScreen('work');
    toast.ok(
      item
        ? `File aperto: con «Salva» diventa la versione nuova di «${item.title}», unita slide per slide.`
        : 'File aperto: con «Salva» diventa una lezione nuova del registro.',
    );
  }

  function resume(doc: ToolDocumentState<LessonDeck>) {
    const { deck, item } = adopt(doc.data);
    if (deck !== doc.data) doc.update(deck);
    setKnownTitle(item?.title ?? null);
    setScreen('work');
  }

  function back() {
    setScreen('list');
    load();
  }

  return (
    <ToolWorkspace
      spec={lessonFile}
      titleOf={(d) => d.title || 'lezione'}
      footnote={`Dentro il registro di ${inside.school}: le lezioni restano nel registro, le vedi solo tu.`}
      side={
        screen === 'work'
          ? (doc) => (
              <DrawerSide
                unsaved={dirty(doc)}
                version={doc.data.basedOn ?? null}
                savedAt={savedAt}
                mergedWith={mergedWith}
                busy={busy}
                onSave={() => void save(doc)}
                onDownload={() => {
                  downloadText(
                    fileNameOf('lezione', doc.data.title),
                    serializeDocument(doc.snapshot()),
                  );
                  toast.ok('File scaricato: è una copia, la lezione resta nel registro.');
                }}
                onBack={back}
              />
            )
          : null
      }
    >
      {(doc) => {
        docRef.current = doc;
        if (screen === 'list')
          return (
            <DeckList
              decks={decks}
              error={error}
              retry={load}
              where={`Sono nel registro di ${inside.school}: le vedi solo tu.`}
              notice={
                dirty(doc) ? (
                  <div className="callout deck-resume" role="status">
                    <p>
                      In questo browser c’è una lezione con modifiche non salvate nel registro: «
                      {titleOfDeck(doc.data)}».
                    </p>
                    <div className="scrivi-actions">
                      <button type="button" className="btn accent" onClick={() => resume(doc)}>
                        Riprendila
                      </button>
                      <button
                        type="button"
                        className="btn ghost"
                        onClick={() => {
                          if (window.confirm('Scarto le modifiche non salvate nel registro?'))
                            doc.reset();
                        }}
                      >
                        Scartala
                      </button>
                    </div>
                  </div>
                ) : null
              }
              onNew={() => newDeck(doc)}
              onOpen={(d) => {
                if (doc.data.deckId === d.id && dirty(doc)) return resume(doc);
                if (dirty(doc) && !window.confirm(LOSS)) return;
                void openDeck(doc, d);
              }}
              onDuplicate={(d) => void copyOf(doc, d)}
              onWithdraw={(d, reason) => withdraw(doc, d, reason)}
              onImport={(file) => void importFile(doc, file)}
              loadWithdrawn={() => drawer.decks(true)}
            />
          );
        return (
          <>
            <Editor
              doc={doc}
              inside={{ school: inside.school, adopt: (deck) => adopt(deck).deck }}
            />
            {pending ? (
              <MergeDialog
                latest={pending.theirs.basedOn ?? null}
                conflicts={pending.conflicts}
                choices={choices}
                busy={busy}
                onChoose={(id, choice) => setChoices((c) => ({ ...c, [id]: choice }))}
                onSave={() => void resolve(doc)}
                onClose={() => setPending(null)}
              />
            ) : null}
          </>
        );
      }}
    </ToolWorkspace>
  );
}
