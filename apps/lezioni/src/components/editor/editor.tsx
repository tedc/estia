'use client';

import { type DeckCheck, type LessonDeck, resolveRules, type Slide } from '@registro/lesson-deck';
import { type ToolDocumentState, toolHref, useTool } from '@registro/tool-kit/react';
import { Block } from '@registro/ui/blocks';
import {
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { wallDeck } from '../../canvas/wall';
import {
  duplicateSlide,
  indexOfSlide,
  insertSlideAfter,
  moveSlideTo,
  restoreSlide,
  updateSlide,
  type WithdrawnSlide,
  withdrawSlide,
} from '../../editor/edit';
import { fieldCandidates, fieldId } from '../../editor/fields';
import { readLessonText } from '../../editor/lesson-file';
import { toFix } from '../../editor/to-fix';
import { SlideThumbnail } from '../slide-thumbnail';
import { DeckHeader } from './deck-header';
import { SlideForm } from './slide-form';
import { TimeAndRhythm } from './time-rhythm';
import { ToFixPanel } from './to-fix-panel';

/** The id of a slide's button in the list, so the focus follows it after a move. */
const slideButtonId = (id: string) => `scrivi-slide-${id}`;
const DRAG_TYPE = 'application/x-estia-slide';

function slideName(slide: Slide, position: number) {
  return `Slide ${position}${slide.title ? ` «${slide.title}»` : ', senza titolo'}`;
}

/** Inside the register (LEZ-7): the school, and what a file opened here becomes. */
export interface EditorInside {
  school: string;
  /** A file's lesson as the drawer takes it: back to its item if it is the teacher's, else new. */
  adopt: (deck: LessonDeck) => LessonDeck;
}

/**
 * The editor of «Scrivi» (LEZ-11): the presentation one slide at a time, in the document of the
 * tools' workspace. Alone it is saved to a file or to Drive; inside the register (LEZ-7) in the
 * teacher's drawer, from the side panel.
 */
export function Editor({
  doc,
  inside,
}: {
  doc: ToolDocumentState<LessonDeck>;
  inside?: EditorInside;
}) {
  const tool = useTool();
  const deck = doc.data;
  const rules = useMemo(() => resolveRules(deck.preset), [deck.preset]);
  const wall = useMemo(() => wallDeck(deck, rules), [deck, rules]);
  const fix = useMemo(() => toFix(deck, rules), [deck, rules]);
  const [selectedId, setSelectedId] = useState<string | null>(deck.slides[0]?.id ?? null);
  const index = selectedId === null ? -1 : indexOfSlide(deck, selectedId);
  const current = deck.slides[index >= 0 ? index : 0] ?? null;
  const position = index >= 0 ? index + 1 : 1;
  const [said, setSaid] = useState('');
  // Every slide withdrawn in this visit, the last on top: a second «Ritira» never loses the first.
  const [withdrawnStack, setWithdrawnStack] = useState<WithdrawnSlide[]>([]);
  const withdrawn = withdrawnStack[withdrawnStack.length - 1] ?? null;
  const [importNote, setImportNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [focusOn, setFocusOn] = useState<{ ids: string[] } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const importInput = useRef<HTMLInputElement>(null);

  // A file opened from the saving panel brings other slides: the first is the current one.
  useEffect(() => {
    if (selectedId === null || indexOfSlide(deck, selectedId) < 0)
      setSelectedId(deck.slides[0]?.id ?? null);
  }, [deck, selectedId]);

  // The focus goes where it was asked once the slide asked for is drawn.
  useEffect(() => {
    if (!focusOn) return;
    for (const id of focusOn.ids) {
      const el = document.getElementById(id);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'center' });
        break;
      }
    }
    setFocusOn(null);
  }, [focusOn]);

  const change = (next: (d: LessonDeck) => LessonDeck) => doc.update(next);
  const changeSlide = (id: string) => (fn: (s: Slide) => Slide) =>
    change((d) => updateSlide(d, id, fn));

  function select(id: string, focusForm = false) {
    setSelectedId(id);
    if (focusForm) setFocusOn({ ids: [fieldId(id, 'title')] });
  }

  function addAfter() {
    const { deck: next, id } = insertSlideAfter(deck, current?.id ?? null);
    doc.update(next);
    setSelectedId(id);
    setSaid(`Slide nuova in posizione ${indexOfSlide(next, id) + 1}.`);
    setFocusOn({ ids: [fieldId(id, 'title')] });
  }

  function duplicate() {
    if (!current) return;
    const { deck: next, id } = duplicateSlide(deck, current.id);
    doc.update(next);
    setSelectedId(id);
    setSaid(`${slideName(current, position)} duplicata: la copia è la slide ${position + 1}.`);
    setFocusOn({ ids: [fieldId(id, 'title')] });
  }

  function move(id: string, to: number, keepFocus: boolean) {
    const next = moveSlideTo(deck, id, to);
    if (next === deck) return;
    doc.update(next);
    setSelectedId(id);
    const at = indexOfSlide(next, id);
    const slide = next.slides[at] as Slide;
    setSaid(`${slideName(slide, at + 1)}: ora è la slide ${at + 1} di ${next.slides.length}.`);
    if (keepFocus) setFocusOn({ ids: [slideButtonId(id)] });
  }

  function toggleHidden() {
    if (!current) return;
    const hidden = !current.hidden;
    change((d) => updateSlide(d, current.id, (s) => ({ ...s, hidden })));
    setSaid(
      hidden
        ? `${slideName(current, position)} nascosta: resta nel file, non va sul muro.`
        : `${slideName(current, position)} di nuovo sul muro.`,
    );
  }

  function withdraw() {
    if (!current) return;
    const { deck: next, withdrawn: out } = withdrawSlide(deck, current.id);
    if (!out) return;
    doc.update(next);
    setWithdrawnStack((stack) => [...stack, out]);
    const after = next.slides[Math.min(out.index, next.slides.length - 1)] ?? null;
    setSelectedId(after?.id ?? null);
    setSaid(`${slideName(current, position)} ritirata. «Rimettila» la riporta al suo posto.`);
    setFocusOn({ ids: ['scrivi-restore'] });
  }

  function putBack() {
    if (!withdrawn) return;
    const next = restoreSlide(deck, withdrawn);
    const back = next.slides[Math.min(withdrawn.index, next.slides.length - 1)] as Slide;
    doc.update(next);
    setWithdrawnStack((stack) => stack.slice(0, -1));
    setSelectedId(back.id);
    setSaid(`${slideName(back, indexOfSlide(next, back.id) + 1)} rimessa al suo posto.`);
    setFocusOn({ ids: [slideButtonId(back.id)] });
  }

  function goTo(check: DeckCheck) {
    if (check.slideId) setSelectedId(check.slideId);
    setFocusOn({ ids: fieldCandidates(check.slideId, check.field) });
  }

  function onListKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    // With a modifier, so typing never moves anything (WCAG 2.1.4).
    if (!event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    move(id, indexOfSlide(deck, id) + (event.key === 'ArrowUp' ? -1 : 1), true);
  }

  function onDrop(event: DragEvent<HTMLLIElement>, to: number) {
    event.preventDefault();
    const id = event.dataTransfer.getData(DRAG_TYPE) || dragging;
    setDragging(null);
    if (id) move(id, to, true);
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (
      doc.unsaved &&
      !window.confirm(
        inside
          ? 'Le modifiche non salvate nel registro andranno perse. Apro la lezione?'
          : 'Le modifiche non salvate su file andranno perse. Apro la lezione?',
      )
    )
      return;
    const read = readLessonText(await file.text());
    if (!read.ok) {
      setImportNote({ ok: false, text: `«${file.name}» non si apre: ${read.error}` });
      return;
    }
    const opened = inside ? inside.adopt(read.deck) : read.deck;
    doc.update(opened);
    setSelectedId(opened.slides[0]?.id ?? null);
    setWithdrawnStack([]);
    setImportNote({
      ok: true,
      text: `Aperta «${read.deck.title || file.name}»${
        read.warnings.length ? `: ${read.warnings.join(' ')}` : '.'
      }`,
    });
  }

  const projected = current ? wall.slides.find((s) => s.id === current.id) : undefined;

  return (
    <div className="scrivi">
      <div className="scrivi-top">
        <h1 className="tool-title">Scrivi la lezione</h1>
        <div className="scrivi-actions">
          <a
            className="btn accent"
            href={toolHref(tool, '/regia/?d=scrivi')}
            target="_blank"
            rel="noopener"
          >
            Prova in Regia<span className="sr-only"> (si apre in un’altra scheda)</span>
          </a>
          <a
            className="btn line"
            href={toolHref(tool, '/stampa/?d=scrivi')}
            target="_blank"
            rel="noopener"
          >
            Stampa<span className="sr-only"> (dispensa, scaletta, foglio; in un’altra scheda)</span>
          </a>
          <button type="button" className="btn line" onClick={() => importInput.current?.click()}>
            Apri un file di lezione…
          </button>
          <input
            ref={importInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void importFile(e)}
          />
        </div>
      </div>
      <p className="muted">
        {inside
          ? `Ogni modifica resta in questo browser finché non premi «Salva»: allora diventa una versione tra le tue lezioni del registro di ${inside.school}.`
          : 'Ogni modifica resta in questo browser.'}{' '}
        «Apri un file di lezione» legge anche i file scritti da un agente o da arthistory; «Prova in
        Regia» apre questa lezione così com’è adesso, «Stampa» ne fa dispensa, scaletta e foglio
        delle risposte.
      </p>
      {importNote ? (
        <p
          role={importNote.ok ? 'status' : 'alert'}
          className={importNote.ok ? 'muted' : 'callout'}
        >
          {importNote.text}
        </p>
      ) : null}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>

      <Block title="Intestazione">
        <DeckHeader deck={deck} onChange={(patch) => change((d) => ({ ...d, ...patch }))} />
      </Block>

      <Block title="Tempo e ritmo">
        <TimeAndRhythm
          deck={deck}
          rules={rules}
          selectedId={current?.id ?? null}
          onSelect={(id) => select(id, true)}
        />
      </Block>

      <Block title="Da sistemare">
        <ToFixPanel fix={fix} onGo={goTo} />
      </Block>

      <section className="scrivi-slides" aria-labelledby={fieldId(null, 'slides')}>
        <h2 id={fieldId(null, 'slides')} tabIndex={-1}>
          Slide
        </h2>
        {withdrawn ? (
          <p className="callout scrivi-withdrawn">
            Hai ritirato {slideName(withdrawn.slide, withdrawn.index + 1)}
            {withdrawnStack.length > 1
              ? ` e prima ${withdrawnStack.length === 2 ? 'un’altra' : `altre ${withdrawnStack.length - 1}`}: «Rimettila» le riporta una per volta`
              : ''}
            .{' '}
            <button id="scrivi-restore" type="button" className="btn small line" onClick={putBack}>
              Rimettila
            </button>
          </p>
        ) : null}
        <div className="scrivi-columns">
          <div className="scrivi-list-side">
            <p className="muted" id="scrivi-list-hint">
              Trascina una slide per spostarla, oppure Alt+↑ e Alt+↓ sulla slide scelta.
            </p>
            {deck.slides.length ? (
              <ol className="scrivi-list" aria-describedby="scrivi-list-hint">
                {deck.slides.map((slide, k) => (
                  <li
                    key={slide.id}
                    draggable
                    data-dragging={dragging === slide.id ? 'true' : undefined}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, slide.id);
                      e.dataTransfer.effectAllowed = 'move';
                      setDragging(slide.id);
                    }}
                    onDragEnd={() => setDragging(null)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                    }}
                    onDrop={(e) => onDrop(e, k)}
                  >
                    <button
                      type="button"
                      id={slideButtonId(slide.id)}
                      className="scrivi-slide"
                      aria-current={slide.id === current?.id ? 'true' : undefined}
                      onClick={() => select(slide.id)}
                      onKeyDown={(e) => onListKey(e, slide.id)}
                    >
                      <span className="scrivi-slide-n">{k + 1}.</span>{' '}
                      <span className="scrivi-slide-title">{slide.title || 'senza titolo'}</span>
                      {slide.hidden ? <span className="scrivi-slide-tag"> · nascosta</span> : null}
                      {slide.minutes !== null ? (
                        <span className="muted"> · {slide.minutes}′</span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p>Nessuna slide ancora.</p>
            )}
            <button type="button" className="btn accent" onClick={addAfter}>
              {current ? 'Nuova slide dopo questa' : 'Nuova slide'}
            </button>
          </div>

          {current ? (
            <section className="scrivi-current" aria-label={slideName(current, position)}>
              <div className="scrivi-actions scrivi-toolbar">
                <button type="button" className="btn small line" onClick={duplicate}>
                  Duplica
                </button>
                <button
                  type="button"
                  className="btn small line"
                  disabled={position === 1}
                  onClick={() => move(current.id, index - 1, false)}
                >
                  Sposta su
                </button>
                <button
                  type="button"
                  className="btn small line"
                  disabled={position === deck.slides.length}
                  onClick={() => move(current.id, index + 1, false)}
                >
                  Sposta giù
                </button>
                <button
                  type="button"
                  className="btn small line"
                  aria-pressed={current.hidden}
                  onClick={toggleHidden}
                >
                  Nascondi
                </button>
                <button type="button" className="btn small ghost" onClick={withdraw}>
                  Ritira
                </button>
              </div>
              {projected ? (
                <SlideThumbnail
                  fluid
                  slide={projected}
                  width={480}
                  label={`Sul muro: ${slideName(current, position)}`}
                />
              ) : (
                <p className="callout">
                  Slide nascosta: resta nel file e nelle note, ma non va sul muro né agli studenti.
                </p>
              )}
              <SlideForm
                slide={current}
                position={position}
                rules={rules}
                onChange={changeSlide(current.id)}
              />
            </section>
          ) : null}
        </div>
      </section>
    </div>
  );
}
