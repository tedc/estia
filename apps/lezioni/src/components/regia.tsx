'use client';

import {
  initialPresenterState,
  type LessonDeck,
  linkStatus,
  type PresenterCommand,
  type PresenterState,
  parseFromProjector,
  pauseNumbers,
  presetRules,
  reducePresenter,
  regiaReceive,
  SCALE_MAX,
  SCALE_MIN,
  type Slide,
  shownSlides,
} from '@registro/lesson-deck';
import { toolHref, useTool } from '@registro/tool-kit/react';
import { Dialog, Scroll } from '@registro/ui/blocks';
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CANVAS } from '../canvas/canvas';
import { channelName, type ToWall } from '../canvas/channel';
import { keyBelongsToTarget, SINGLE_KEYS_STORAGE } from '../canvas/keys';
import {
  LESSON_THEMES,
  type LessonTheme,
  readTheme,
  THEMES,
  themeVariables,
} from '../canvas/themes';
import { wallDeck } from '../canvas/wall';
// The invented presentation opens the Regia until the drawer of the register (LEZ-7) gives the teacher's.
import { demoDeck } from '../demo';
import { readLessonText } from '../editor/lesson-file';
import { overrunNotice, plannedMinutes, readClock } from '../regia/clock';
import { type GobboView, gobboPanels } from '../regia/gobbo';
import { REGIA_KEYS, type RegiaAction, regiaAction } from '../regia/keys';
import { openProjection } from '../regia/open-projection';
import { DEFAULT_ROOM, loadRoomScale, ROOM_STORAGE, roomKey, saveRoomScale } from '../regia/room';
import { loadSession, saveSession } from '../regia/session';
import { Gobbo } from './gobbo';
import { ProjectedSlideView } from './projected-slide';
import { ScaledCanvas } from './scaled-canvas';
import { SlideThumbnail } from './slide-thumbnail';

const THEME_STORAGE = 'estia-lezioni:tema';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readStored(key: string): string | null {
  try {
    return storage()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    storage()?.setItem(key, value);
  } catch {
    // A browser that keeps nothing: the choice lasts as long as the page.
  }
}

/** A channel key of its own for this Regia, unless the address names one (`?c=`). */
function newChannelKey(): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `regia-${random}`;
}

/** The width of a box, measured again when it changes. */
function useBoxSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((old) =>
        Math.abs(old.width - r.width) < 1 && Math.abs(old.height - r.height) < 1
          ? old
          : { width: r.width, height: r.height },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, size] as const;
}

function zoomName(zoom: number): string {
  if (zoom <= 0) return 'la slide intera';
  if (zoom === 1) return 'l’immagine';
  return `il dettaglio ${zoom - 1}`;
}

/**
 * The Regia: the teacher's screen (LEZ-9, LEZ-10; plan docs/plans/2026-11-21-lezioni.md §7, as in
 * arthistory). On the left what the wall shows now (the real canvas scaled: a click there acts on the
 * wall) and what comes next; on the right the «Gobbo · solo per te». The Regia is the only source of
 * truth: it reduces the state with `reducePresenter`, sends the wall the presentation already projected
 * (`wallDeck`, never the notes) and the state, and applies the wall's requests as its own commands.
 * Its keys act only while it has the focus, never in a field or a dialog, and those of one character
 * turn off (WCAG 2.1.4).
 */
export function Regia({
  channelKey,
  initialDeck,
}: {
  channelKey: string | null;
  /** The lesson to open (the editor's, from the browser); without one the invented lesson. */
  initialDeck?: LessonDeck;
}) {
  const tool = useTool();
  const [deck, setDeck] = useState<LessonDeck>(() => initialDeck ?? demoDeck());
  const rules = useMemo(() => presetRules(deck.preset), [deck.preset]);
  const wall = useMemo(() => wallDeck(deck, rules), [deck, rules]);
  const shown = useMemo(() => shownSlides(deck), [deck]);
  const numbers = useMemo(() => pauseNumbers(shown), [shown]);
  const [state, setState] = useState<PresenterState>(() => initialPresenterState(deck));
  const [theme, setTheme] = useState<LessonTheme>('lavagna');
  const [room, setRoom] = useState(DEFAULT_ROOM);
  const [view, setView] = useState<GobboView>('study');
  const [solo, setSolo] = useState(false);
  const [help, setHelp] = useState(false);
  const [singleKeys, setSingleKeys] = useState(true);
  const [fileNote, setFileNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [key] = useState(() => channelKey ?? newChannelKey());
  // The lesson opened from a file in this tab: kept for a reload (`regia/session.ts`).
  const [fileDeck, setFileDeck] = useState<LessonDeck | null>(null);
  const restored = useRef(false);
  // The lesson starts at the first action, not when the page opens.
  const [started, setStarted] = useState<number | null>(null);
  // When the slide on the wall arrived: a visit, so coming back to a slide starts its clock again.
  const [entry, setEntry] = useState<{ id: string | null; at: number }>(() => ({
    id: null,
    at: Date.now(),
  }));
  const [now, setNow] = useState(() => Date.now());
  const [lastBeat, setLastBeat] = useState<number | null>(null);
  const [overrunSay, setOverrunSay] = useState('');
  const overrunTold = useRef<string | null>(null);
  const loaded = useRef(false);
  const stage = useRef<HTMLElement>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const projection = useRef<Window | null>(null);
  const latest = useRef({ deck, state, wall, theme });
  latest.current = { deck, state, wall, theme };

  const roomRef = useRef(room);
  roomRef.current = room;
  // Before the loading below, so its first run (the size of before loading) saves nothing.
  // The size belongs to the room of now (a ref: changing room loads its size, it does not save).
  useEffect(() => {
    if (loaded.current) saveRoomScale(storage(), roomRef.current, state.scale);
  }, [state.scale]);

  // --- Settings kept in the browser: the theme, the room and its text size, the single keys ---
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the Regia opens.
  useEffect(() => {
    setTheme(readTheme(readStored(THEME_STORAGE)));
    const savedRoom = roomKey(readStored(ROOM_STORAGE) ?? DEFAULT_ROOM);
    setRoom(savedRoom);
    const scale = loadRoomScale(storage(), savedRoom);
    setState((s) => ({ ...s, scale }));
    setSingleKeys(readStored(SINGLE_KEYS_STORAGE) !== 'off');
    // A reload in the middle of the lesson: the same slide, the same clock, the same file.
    const session = loadSession(sessionStore(), key);
    if (session) {
      const back = session.deck ?? latest.current.deck;
      if (session.deck) {
        setDeck(session.deck);
        setFileDeck(session.deck);
      }
      setState(() => {
        const first = initialPresenterState(back, scale);
        return session.slideId
          ? reducePresenter(first, { type: 'goTo', slideId: session.slideId }, back)
          : first;
      });
      setStarted(session.started);
    }
    restored.current = true;
    // Without `?c=` the key is this Regia's own: written in the address, so a reload keeps the
    // channel and the projection already on the wall finds its Regia again.
    if (!channelKey) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('c', key);
        window.history.replaceState(window.history.state, '', url);
      } catch {
        // An address that cannot change: the channel lasts as long as the page.
      }
    }
    loaded.current = true;
    stage.current?.focus();
  }, []);

  useEffect(() => {
    if (!restored.current) return;
    saveSession(sessionStore(), key, { slideId: state.slideId, started, deck: fileDeck });
  }, [key, state.slideId, started, fileDeck]);

  const start = useCallback(() => setStarted((s) => s ?? Date.now()), []);

  const dispatch = useCallback(
    (command: PresenterCommand) => {
      start();
      setState((old) => reducePresenter(old, command, latest.current.deck));
    },
    [start],
  );

  // --- The channel with the wall ---
  const post = useCallback((message: ToWall) => channel.current?.postMessage(message), []);
  const sendAll = useCallback(() => {
    const { wall: w, theme: t, state: s } = latest.current;
    post({ type: 'deck', deck: w, theme: t });
    post({ type: 'state', state: s });
  }, [post]);

  useEffect(() => {
    const ch = new BroadcastChannel(channelName(key));
    channel.current = ch;
    ch.onmessage = (event: MessageEvent<unknown>) => {
      const message = parseFromProjector(event.data);
      if (!message) return;
      const receipt = regiaReceive(message);
      setLastBeat(receipt.beat === 'alive' ? Date.now() : null);
      if (receipt.reply) sendAll();
      if (receipt.proposal) dispatch(receipt.proposal);
    };
    const goodbye = () => ch.postMessage({ type: 'close' } satisfies ToWall);
    window.addEventListener('pagehide', goodbye);
    return () => {
      window.removeEventListener('pagehide', goodbye);
      goodbye();
      ch.close();
      channel.current = null;
    };
  }, [key, sendAll, dispatch]);

  useEffect(() => {
    post({ type: 'deck', deck: wall, theme });
    post({ type: 'state', state: latest.current.state });
  }, [wall, theme, post]);
  useEffect(() => {
    post({ type: 'state', state });
  }, [state, post]);

  // The deck changed under the state (a file opened): follow it.
  useEffect(() => {
    setState((old) => reducePresenter(old, { type: 'sync' }, deck));
  }, [deck]);

  // --- Clocks: the slide since it reached the wall, the lesson since the first action ---
  useEffect(() => {
    const at = Date.now();
    setEntry({ id: state.slideId, at });
    setNow(at);
    setOverrunSay('');
  }, [state.slideId]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const index = Math.max(
    0,
    shown.findIndex((s) => s.id === state.slideId),
  );
  const slide: Slide | undefined = shown[index];
  const next: Slide | undefined = shown[index + 1];
  const onWall = wall.slides.find((s) => s.id === slide?.id);
  const nextOnWall = wall.slides.find((s) => s.id === next?.id);
  // Until the effect above records the visit, the new slide is at zero (never the old slide's time).
  const visit = entry.id === state.slideId ? entry : null;
  const visitKey = visit ? `${visit.id}@${visit.at}` : null;
  const slideClock = readClock(visit ? (now - visit.at) / 1000 : 0, slide?.minutes ?? null);
  const planned = useMemo(() => plannedMinutes(shown), [shown]);
  const lessonClock = started === null ? null : readClock((now - started) / 1000, planned);
  const link = linkStatus(lastBeat, now);
  const pause = slide?.pause ? state.pause : 'off';
  const images = onWall?.images.length ?? 0;

  useEffect(() => {
    const notice = overrunNotice(
      visitKey,
      slideClock.over,
      slide?.minutes ?? null,
      overrunTold.current,
    );
    overrunTold.current = notice.told;
    if (notice.say) setOverrunSay(notice.say);
  }, [visitKey, slideClock.over, slide?.minutes]);

  // --- Focus: back to the Regia when the control that had it is gone (zoom, solo, dialogs) ---
  // biome-ignore lint/correctness/useExhaustiveDependencies: these change what is on the screen.
  useEffect(() => {
    const active = document.activeElement;
    if (!help && (!active || active === document.body || !active.isConnected))
      stage.current?.focus();
  }, [state.zoom, state.slideId, solo, help, state.black]);

  const panels = useMemo(
    () => (slide ? gobboPanels(slide, { rules, view, pauseNumber: numbers[index] ?? 0 }) : []),
    [slide, rules, view, numbers, index],
  );

  const projectionUrl = `${toolHref(tool, '/proiezione/')}?c=${encodeURIComponent(key)}`;
  const openWall = useCallback(async () => {
    start();
    const open = projection.current;
    if (open && !open.closed) {
      open.focus();
      return;
    }
    projection.current = await openProjection(projectionUrl, `estia-lezioni-${key}`);
  }, [projectionUrl, key, start]);

  function act(action: RegiaAction) {
    switch (action.type) {
      case 'go':
        return dispatch({ type: 'go', delta: action.delta });
      case 'first':
        return shown[0] && dispatch({ type: 'goTo', slideId: shown[0].id });
      case 'last': {
        const last = shown[shown.length - 1];
        return last && dispatch({ type: 'goTo', slideId: last.id });
      }
      case 'black':
        return dispatch({ type: 'black' });
      case 'projection':
        return void openWall();
      case 'solo':
        return setSolo((v) => !v);
      case 'view':
        return setView((v) => (v === 'study' ? 'spoken' : 'study'));
      case 'zoom':
        return dispatch({ type: 'zoomNext' });
      case 'pause':
        return dispatch({ type: 'pause' });
      case 'scale':
        return dispatch({ type: 'scale', delta: action.delta });
      case 'escape':
        if (state.zoom) return dispatch({ type: 'zoom', which: 0 });
        return setSolo(false);
      case 'help':
        return setHelp(true);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (keyBelongsToTarget(event.target, event.key)) return;
    // The gobbo scrolls with ↑ ↓ while it has the focus; ← → always move the slides.
    if (
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      (event.target as Element).closest?.('.regia-gobbo-scroll')
    )
      return;
    const action = regiaAction(event.key, singleKeys);
    if (!action) return;
    event.preventDefault();
    act(action);
  }

  function changeSingleKeys(on: boolean) {
    setSingleKeys(on);
    writeStored(SINGLE_KEYS_STORAGE, on ? 'on' : 'off');
  }

  function changeTheme(value: string) {
    const t = readTheme(value);
    setTheme(t);
    writeStored(THEME_STORAGE, t);
  }

  function changeRoom(value: string) {
    setRoom(value);
    const name = roomKey(value);
    writeStored(ROOM_STORAGE, name);
    const scale = loadRoomScale(storage(), name);
    setState((s) => (s.scale === scale ? s : { ...s, scale }));
  }

  async function openFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // A file saved by the editor (the tools' envelope) or a lesson alone (an agent's, arthistory's).
    const result = readLessonText(await file.text());
    if (!result.ok) {
      setFileNote({ ok: false, text: `«${file.name}» non si apre: ${result.error}` });
      return;
    }
    setDeck(result.deck);
    setFileDeck(result.deck);
    setState(initialPresenterState(result.deck, latest.current.state.scale));
    setFileNote({ ok: true, text: `Aperta «${result.deck.title || file.name}».` });
  }

  const announce = !slide
    ? 'La presentazione non ha slide da proiettare.'
    : `Slide ${index + 1} di ${shown.length}: ${slide.title}${state.black ? '. Schermo nero' : ''}${
        pause === 'question'
          ? '. Sul muro la domanda'
          : pause === 'answer'
            ? '. Risposta svelata'
            : ''
      }`;
  const scalePercent = `${Math.round(state.scale * 100)}%`;

  const live = (
    <>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <p className="sr-only" aria-live="polite">
        {overrunSay}
      </p>
    </>
  );

  const scaleButtons = (
    <span className="regia-group">
      <button
        type="button"
        className="btn line small"
        onClick={() => act({ type: 'scale', delta: -0.1 })}
        disabled={state.scale <= SCALE_MIN}
        aria-label="A−: testo più piccolo sul muro (−)"
      >
        A−
      </button>
      <span className="regia-scale">
        <span className="sr-only">Testo sul muro: </span>
        {scalePercent}
      </span>
      <button
        type="button"
        className="btn line small"
        onClick={() => act({ type: 'scale', delta: 0.1 })}
        disabled={state.scale >= SCALE_MAX}
        aria-label="A+: testo più grande sul muro (+)"
      >
        A+
      </button>
    </span>
  );

  const zoomButton = (
    <button
      type="button"
      className="btn line small"
      onClick={() => act({ type: 'zoom' })}
      disabled={images === 0}
      aria-pressed={state.zoom > 0}
    >
      Zoom (I): {zoomName(state.zoom)}
    </button>
  );

  // --- «Solo slide»: one screen only (the board mirrored on the laptop), the Regia becomes the wall ---
  if (solo) {
    return (
      <main
        ref={stage}
        tabIndex={-1}
        className={`regia-solo${state.zoom ? ' projector-zoom' : ''}`}
        style={themeVariables(theme)}
        data-theme={theme}
        onKeyDown={onKeyDown}
        aria-label="Regia in «Solo slide»: S o Esc per tornare al gobbo, ? per i tasti"
      >
        <h1 className="sr-only">Solo slide: {deck.title}</h1>
        {onWall && !state.black && (
          <ScaledCanvas className="projector-canvas">
            <ProjectedSlideView
              slide={onWall}
              theme={theme}
              scale={state.scale}
              zoom={state.zoom}
              pause={pause}
              onImage={(which) => dispatch({ type: 'zoom', which })}
            />
          </ScaledCanvas>
        )}
        {state.black && (
          <div className="projector-black">
            <p className="sr-only">Schermo nero</p>
          </div>
        )}
        <nav className="wall-controls regia-solo-controls" aria-label="Comandi di «Solo slide»">
          <button
            type="button"
            onClick={() => act({ type: 'go', delta: -1 })}
            disabled={index <= 0}
          >
            <span aria-hidden="true">← </span>Indietro
          </button>
          <button
            type="button"
            onClick={() => act({ type: 'go', delta: 1 })}
            disabled={index >= shown.length - 1}
          >
            Avanti<span aria-hidden="true"> →</span>
          </button>
          <button type="button" onClick={() => setSolo(false)}>
            Torna alla Regia (S)
          </button>
        </nav>
        {live}
        {help && (
          <KeysDialog
            singleKeys={singleKeys}
            onSingleKeys={changeSingleKeys}
            onClose={() => setHelp(false)}
          />
        )}
      </main>
    );
  }

  return (
    <main
      ref={stage}
      tabIndex={-1}
      className="regia"
      onKeyDown={onKeyDown}
      aria-label="Regia: le frecce cambiano slide, ? elenca i tasti"
    >
      <header className="regia-bar">
        <h1 className="regia-title">
          Regia<span className="regia-deck"> · {deck.title || 'senza titolo'}</span>
        </h1>
        <p className="regia-link" data-link={link}>
          <span className="regia-dot" aria-hidden="true" />
          {link === 'connected' ? 'Proiettore collegato' : 'Proiettore spento'}
        </p>
        <div className="regia-tools">
          <button
            type="button"
            className="btn accent small"
            onClick={() => act({ type: 'projection' })}
          >
            {link === 'connected' ? 'Porta avanti la proiezione (P)' : 'Apri proiezione (P)'}
          </button>
          <button type="button" className="btn line small" onClick={() => setSolo(true)}>
            Solo slide (S)
          </button>
          <label className="field regia-field">
            <span>Aula</span>
            <input
              value={room}
              onChange={(e) => changeRoom(e.target.value)}
              maxLength={40}
              autoComplete="off"
            />
          </label>
          {scaleButtons}
          <label className="field regia-field">
            <span>Tema del muro</span>
            <select value={theme} onChange={(e) => changeTheme(e.target.value)}>
              {LESSON_THEMES.map((t) => (
                <option key={t} value={t}>
                  {THEMES[t].label}
                </option>
              ))}
            </select>
          </label>
          <label className="btn line small">
            Apri un file…
            <input
              type="file"
              className="sr-only"
              accept=".json,application/json"
              onChange={(e) => void openFile(e)}
            />
          </label>
          <button type="button" className="btn line small" onClick={() => setHelp(true)}>
            Tasti (?)
          </button>
          <a className="btn ghost small" href={toolHref(tool, '/')}>
            Esci dalla Regia
          </a>
        </div>
        {fileNote && (
          <p
            className={fileNote.ok ? 'regia-note' : 'regia-note regia-error'}
            role={fileNote.ok ? 'status' : 'alert'}
          >
            {fileNote.text}
          </p>
        )}
      </header>

      <div className="regia-body">
        <div className="regia-left">
          <section className="regia-now" aria-labelledby="regia-now">
            <div className="regia-head">
              <h2 id="regia-now">Sul muro adesso</h2>
              {state.black && <strong className="regia-flag">Schermo nero</strong>}
            </div>
            <WallNow
              slide={onWall}
              theme={theme}
              state={state}
              pause={pause}
              label={slide ? `Sul muro adesso: ${slide.title}` : 'Sul muro adesso'}
              onImage={(which) => dispatch({ type: 'zoom', which })}
            />
            <div className="regia-group">
              {zoomButton}
              {slide?.pause && (
                <button
                  type="button"
                  className="btn line small"
                  onClick={() => act({ type: 'pause' })}
                >
                  Pausa (D):{' '}
                  {pause === 'off'
                    ? 'mostra la domanda'
                    : pause === 'question'
                      ? 'svela la risposta'
                      : 'torna alla slide'}
                </button>
              )}
            </div>
          </section>
          <section className="regia-next" aria-labelledby="regia-next">
            <h2 id="regia-next">Poi</h2>
            {next && nextOnWall ? (
              <div className="regia-next-row">
                <SlideThumbnail
                  slide={nextOnWall}
                  theme={theme}
                  scale={state.scale}
                  width={200}
                  label={`Poi: ${next.title}`}
                />
                <p className="regia-next-move">
                  <strong>{next.title}</strong>
                  {(() => {
                    const move = rules.moves.find((m) => m.id === next.move);
                    const parts = [move?.label, next.minutes ? `${next.minutes}′` : null].filter(
                      Boolean,
                    );
                    return parts.length > 0 ? <span> · {parts.join(' · ')}</span> : null;
                  })()}
                </p>
              </div>
            ) : (
              <div className="regia-last">
                <p>Ultima slide: chiudi richiamando il filo rosso.</p>
                {deck.thread.trim() && (
                  <p>
                    <strong>Il filo rosso:</strong> {deck.thread}
                  </p>
                )}
                {deck.homework.trim() && (
                  <p className="regia-homework">
                    <strong>Prima di congedarli:</strong> {deck.homework}
                  </p>
                )}
              </div>
            )}
          </section>
        </div>

        <section className="regia-gobbo" aria-labelledby="regia-gobbo">
          <h2 id="regia-gobbo">Gobbo · solo per te</h2>
          <Scroll className="regia-gobbo-scroll" label="Note del gobbo, scorrono con ↑ ↓">
            <Gobbo
              panels={panels}
              pause={pause}
              onPause={() => act({ type: 'pause' })}
              onView={setView}
            />
          </Scroll>
        </section>
      </div>

      <footer className="regia-foot">
        <span className="regia-group">
          <button
            type="button"
            className="btn line small"
            onClick={() => act({ type: 'go', delta: -1 })}
            disabled={index <= 0}
          >
            <span aria-hidden="true">← </span>Indietro
          </button>
          <button
            type="button"
            className="btn line small"
            onClick={() => act({ type: 'go', delta: 1 })}
            disabled={index >= shown.length - 1}
          >
            Avanti<span aria-hidden="true"> →</span>
          </button>
          <button
            type="button"
            className="btn line small"
            aria-pressed={state.black}
            onClick={() => act({ type: 'black' })}
          >
            Nero (B)
          </button>
        </span>
        <nav className="regia-strip" aria-label="Slide della lezione">
          <ol>
            {shown.map((s, k) => {
              const move = rules.moves.find((m) => m.id === s.move);
              const active = move?.register === 'active';
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-current={k === index ? 'step' : undefined}
                    data-active={active ? 'true' : undefined}
                    title={`${k + 1}. ${s.title}${move ? ` · ${move.label}` : ''}`}
                    aria-label={`${k + 1}. ${s.title}${active ? ' · mossa attiva' : ''}`}
                    onClick={() => dispatch({ type: 'goTo', slideId: s.id })}
                  >
                    {k + 1}
                    {active && <span aria-hidden="true">▴</span>}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <div className="regia-clocks">
          <p
            className="regia-clock"
            data-over={slideClock.over ? 'true' : undefined}
            data-late={slideClock.late ? 'true' : undefined}
          >
            <span className="regia-clock-name">
              Slide {index + 1}/{shown.length}
            </span>{' '}
            <span className="regia-time">{slideClock.text}</span>
            {slideClock.overText && <strong className="regia-over"> {slideClock.overText}</strong>}
          </p>
          <p className="regia-clock" data-over={lessonClock?.over ? 'true' : undefined}>
            <span className="regia-clock-name">Lezione</span>{' '}
            {lessonClock ? (
              <>
                <span className="regia-time">{lessonClock.text}</span>
                {lessonClock.overText && (
                  <strong className="regia-over"> {lessonClock.overText}</strong>
                )}
              </>
            ) : (
              <span className="regia-time">parte alla prima azione</span>
            )}
          </p>
        </div>
      </footer>
      {live}
      {help && (
        <KeysDialog
          singleKeys={singleKeys}
          onSingleKeys={changeSingleKeys}
          onClose={() => setHelp(false)}
        />
      )}
    </main>
  );
}

/** «Sul muro adesso»: the canvas of the wall, as large as the column allows; a click acts on the wall. */
function WallNow({
  slide,
  theme,
  state,
  pause,
  label,
  onImage,
}: {
  slide: ReturnType<typeof wallDeck>['slides'][number] | undefined;
  theme: LessonTheme;
  state: PresenterState;
  pause: PresenterState['pause'];
  label: string;
  onImage: (which: number) => void;
}) {
  const [box, size] = useBoxSize<HTMLDivElement>();
  const width = Math.max(
    160,
    Math.floor(Math.min(size.width, ((size.height - 56) * CANVAS.width) / CANVAS.height)),
  );
  return (
    <div ref={box} className="regia-wall">
      {slide && size.width > 0 && (
        <div className="regia-wall-frame">
          <SlideThumbnail
            slide={slide}
            theme={theme}
            scale={state.scale}
            zoom={state.zoom}
            pause={pause}
            width={width}
            label={label}
            onImage={onImage}
          />
          {state.black && (
            <div
              className="regia-wall-black"
              style={{ width, height: (width * CANVAS.height) / CANVAS.width }}
            >
              <span>Schermo nero: la classe guarda te</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function KeysDialog({
  singleKeys,
  onSingleKeys,
  onClose,
}: {
  singleKeys: boolean;
  onSingleKeys: (on: boolean) => void;
  onClose: () => void;
}) {
  return (
    <Dialog title="Tasti della Regia" onClose={onClose} wide>
      <p>
        I tasti funzionano mentre la Regia ha il fuoco, mai dentro un campo. Nel gobbo, con il fuoco
        sulle note, <kbd>↑</kbd> <kbd>↓</kbd> le scorrono.
      </p>
      <table className="wall-keys">
        <caption className="sr-only">Tasti della Regia</caption>
        <thead>
          <tr>
            <th scope="col">Tasto</th>
            <th scope="col">Che cosa fa</th>
          </tr>
        </thead>
        <tbody>
          {REGIA_KEYS.map((k) => (
            <tr key={k.label}>
              <td>
                <kbd>{k.label}</kbd>
              </td>
              <td>
                {k.what}
                {k.single && !singleKeys ? ' (spento)' : ''}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <label className="check">
        <input
          type="checkbox"
          checked={singleKeys}
          onChange={(e) => onSingleKeys(e.target.checked)}
        />{' '}
        Tasti di un solo carattere (Spazio, B, P, S, V, I, D, +, −, ?)
      </label>
    </Dialog>
  );
}
