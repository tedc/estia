'use client';

import {
  type FromProjector,
  HEARTBEAT_MS,
  type ProjectedDeck,
  type ProjectorView,
  projectorReceive,
  SCALE_MAX,
  SCALE_MIN,
  SCALE_STEP,
} from '@registro/lesson-deck';
import { Dialog } from '@registro/ui/blocks';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { channelName, parseToWall } from '../canvas/channel';
import { keyBelongsToTarget, SINGLE_KEYS_STORAGE, WALL_KEYS, wallAction } from '../canvas/keys';
import { DEFAULT_THEME, type LessonTheme, themeVariables } from '../canvas/themes';
import { ProjectedSlideView } from './projected-slide';
import { ScaledCanvas } from './scaled-canvas';

function toggleFullscreen() {
  if (!document.fullscreenElement)
    void document.documentElement.requestFullscreen?.().catch(() => {});
  else void document.exitFullscreen?.().catch(() => {});
}

function readSingleKeys(): boolean {
  try {
    return window.localStorage.getItem(SINGLE_KEYS_STORAGE) !== 'off';
  } catch {
    return true;
  }
}

/** How long the controls stay visible after the pointer moves, on a wall the class looks at. */
const CONTROLS_MS = 3000;

/**
 * The window on the board. Passive by construction: it receives from the Regia the presentation
 * already projected (no notes ever reach this page) and the state, and shows the slide. Its controls
 * and keys ask the Regia, which stays the only source of truth: in class the mouse often ends up on
 * the wrong window, and a control that answers only in the other one is a control that is not there.
 * The keys act only while the projection has the focus (it takes it on opening), never in a field or
 * in the dialog of the keys, and those of one character can be turned off there (WCAG 2.1.4).
 */
export function Projector({ channelKey }: { channelKey: string | null }) {
  const [view, setView] = useState<ProjectorView>(() => projectorReceive(null, null));
  const [deck, setDeck] = useState<ProjectedDeck | null>(null);
  const [theme, setTheme] = useState<LessonTheme>(DEFAULT_THEME);
  const [help, setHelp] = useState(false);
  const [singleKeys, setSingleKeys] = useState(true);
  const [pointer, setPointer] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const stage = useRef<HTMLElement>(null);
  const pointerTimer = useRef<number | undefined>(undefined);

  const ask = useCallback((message: FromProjector) => {
    channel.current?.postMessage(message);
  }, []);

  useEffect(() => {
    setSingleKeys(readSingleKeys());
    stage.current?.focus();
  }, []);

  useEffect(() => {
    const ch = new BroadcastChannel(channelName(channelKey));
    channel.current = ch;
    ch.onmessage = (event: MessageEvent<unknown>) => {
      const message = parseToWall(event.data);
      if (!message) return;
      if (message.type === 'deck') {
        setDeck(message.deck);
        setTheme(message.theme);
        return;
      }
      setView((old) => projectorReceive(old, message));
    };
    ch.postMessage({ type: 'ask' } satisfies FromProjector);
    const beat = window.setInterval(
      () => ch.postMessage({ type: 'present' } satisfies FromProjector),
      HEARTBEAT_MS,
    );
    const goodbye = () => ch.postMessage({ type: 'close' } satisfies FromProjector);
    window.addEventListener('pagehide', goodbye);
    return () => {
      window.clearInterval(beat);
      window.removeEventListener('pagehide', goodbye);
      goodbye();
      ch.close();
      channel.current = null;
    };
  }, [channelKey]);

  useEffect(() => () => window.clearTimeout(pointerTimer.current), []);

  const state = view.state;
  const slides = deck?.slides ?? [];
  const slide =
    state && slides.length > 0
      ? (slides.find((s) => s.id === state.slideId) ??
        slides[Math.min(state.index, slides.length - 1)])
      : undefined;
  const zoom = state?.zoom ?? 0;
  const connected = view.regia === 'connected';
  const black = state?.black ?? false;
  const position = slide ? slides.indexOf(slide) : -1;
  const pause = slide?.pause ? (state?.pause ?? 'off') : 'off';

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (keyBelongsToTarget(event.target, event.key)) return;
    const action = wallAction(event.key, zoom, singleKeys);
    if (!action) return;
    event.preventDefault();
    if (action.type === 'fullscreen') toggleFullscreen();
    else if (action.type === 'help') setHelp(true);
    else ask(action);
  }

  function changeSingleKeys(on: boolean) {
    setSingleKeys(on);
    try {
      window.localStorage.setItem(SINGLE_KEYS_STORAGE, on ? 'on' : 'off');
    } catch {
      // A browser that keeps nothing: the choice lasts as long as the page.
    }
  }

  function showControls() {
    setPointer(true);
    window.clearTimeout(pointerTimer.current);
    pointerTimer.current = window.setTimeout(() => setPointer(false), CONTROLS_MS);
  }

  const announce =
    !slide || black
      ? ''
      : `Slide ${position + 1} di ${slides.length}: ${slide.title}${
          pause === 'question' ? '. Domanda' : pause === 'answer' ? '. Risposta svelata' : ''
        }`;

  return (
    <main
      ref={stage}
      tabIndex={-1}
      className={`projector${zoom ? ' projector-zoom' : ''}${pointer || !connected ? ' projector-pointer' : ''}`}
      data-theme={theme}
      data-regia={view.regia}
      style={themeVariables(theme)}
      onKeyDown={onKeyDown}
      onPointerMove={showControls}
      aria-label="Proiezione: le frecce chiedono alla Regia la slide, ? elenca i tasti"
    >
      <h1 className="sr-only">Proiezione{deck?.title ? `: ${deck.title}` : ''}</h1>
      {slide && !black && (
        <ScaledCanvas className="projector-canvas">
          <ProjectedSlideView
            slide={slide}
            theme={theme}
            scale={state?.scale ?? 1}
            zoom={zoom}
            pause={pause}
            onImage={(which) => ask({ type: 'zoom', which })}
          />
        </ScaledCanvas>
      )}
      {black && (
        <div className="projector-black">
          <p className="sr-only">Schermo nero</p>
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      {!connected && (
        <p className="projector-waiting" role="status">
          {view.regia === 'closed'
            ? 'La Regia è chiusa: riaprila per continuare.'
            : 'In attesa della Regia.'}{' '}
          Premi <kbd>F</kbd> per lo schermo intero, <kbd>?</kbd> per i tasti.
        </p>
      )}
      {!black && (
        <nav className="wall-controls" aria-label="Comandi del muro">
          <button
            type="button"
            onClick={() => ask({ type: 'go', delta: -1 })}
            disabled={!slide || position <= 0}
            aria-label="Slide precedente"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => ask({ type: 'go', delta: 1 })}
            disabled={!slide || position >= slides.length - 1}
            aria-label="Slide successiva"
          >
            →
          </button>
          <button
            type="button"
            onClick={() => ask({ type: 'scale', delta: -SCALE_STEP })}
            disabled={!slide || (state?.scale ?? 1) <= SCALE_MIN}
            aria-label="A−: testo più piccolo"
          >
            A−
          </button>
          <button
            type="button"
            onClick={() => ask({ type: 'scale', delta: SCALE_STEP })}
            disabled={!slide || (state?.scale ?? 1) >= SCALE_MAX}
            aria-label="A+: testo più grande"
          >
            A+
          </button>
          <button type="button" onClick={toggleFullscreen} aria-label="Schermo intero (F)">
            ⛶
          </button>
          <button
            type="button"
            onClick={() => setHelp(true)}
            aria-label="Tasti della proiezione (?)"
          >
            ?
          </button>
        </nav>
      )}
      {help && (
        <Dialog title="Tasti della proiezione" onClose={() => setHelp(false)}>
          <p>
            I tasti funzionano mentre la proiezione ha il fuoco, mai dentro un campo. Chiedono alla
            Regia: è lei che decide.
          </p>
          <table className="wall-keys">
            <caption className="sr-only">Tasti della proiezione</caption>
            <thead>
              <tr>
                <th scope="col">Tasto</th>
                <th scope="col">Che cosa fa</th>
              </tr>
            </thead>
            <tbody>
              {WALL_KEYS.map((k) => (
                <tr key={k.label} data-single={k.single ? 'true' : undefined}>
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
              onChange={(e) => changeSingleKeys(e.target.checked)}
            />{' '}
            Tasti di un solo carattere (Spazio, F, I, +, −, ?)
          </label>
        </Dialog>
      )}
    </main>
  );
}
