import type { LessonDeck, Slide } from './model';

/**
 * The messages between the Regia (the teacher's screen) and the projection on the board (plan
 * docs/plans/2026-11-21-lezioni.md §1 and §7), as in arthistory. The Regia is the only source of truth: it
 * sends the state; the projection shows it and may only ask. A pure reducer, so the Regia, the projection
 * and the tests follow the same rules; the channel (a BroadcastChannel) is a detail of the app.
 *
 * The state never carries the notes: the projection reads the slides already projected (`projectDeck`,
 * which drops hidden slides), so `index` counts the slides shown, and `slideId` says which one it is.
 */

/** What is turned in the game of the slide: cards turned or points lit, and the hands counted per card. */
export interface GameState {
  revealed: number[];
  votes: number[];
}

export interface PresenterState {
  /** Among the slides that are not hidden: the index in the projected deck. */
  index: number;
  slideId: string | null;
  /** The wall is black (the class looks at the teacher). */
  black: boolean;
  /** The text size on the wall: 1 as the slide is written, between `SCALE_MIN` and `SCALE_MAX`. */
  scale: number;
  /** 0 the whole slide, 1 the main image, 2 and on the details in order. */
  zoom: number;
  game: GameState;
  /**
   * The pause of the slide on the wall: `off` the slide, `question` the question and its options,
   * `answer` the same with the answer («risposta svelata»). Only the Regia moves it (the wall cannot
   * ask); every change of slide turns it off, so the next pause starts as a question.
   */
  pause: PausePhase;
}

export const PAUSE_PHASES = ['off', 'question', 'answer'] as const;
export type PausePhase = (typeof PAUSE_PHASES)[number];

export const SCALE_MIN = 0.7;
export const SCALE_MAX = 1.8;
export const SCALE_STEP = 0.1;

/** How often the projection says «presente», and after how much silence the Regia reads it as off. */
export const HEARTBEAT_MS = 2500;
export const SILENCE_MS = 7000;

/** From the Regia: the state (sent on every change and on «chiedo»), and «chiudo» when it closes. */
export type FromRegia = { type: 'state'; state: PresenterState } | { type: 'close' };

/**
 * From the projection. `ask` («chiedo»): just opened, tell me where we are; `present` («presente»): the
 * heartbeat; `go`, `scale`, `zoom`, `reveal`: the controls on the wall, which ask and do not decide;
 * `close` («chiudo»): the projection is closing.
 */
export type FromProjector =
  | { type: 'ask' }
  | { type: 'present' }
  | { type: 'go'; delta: number }
  | { type: 'scale'; delta: number }
  | { type: 'zoom'; which: number }
  | { type: 'reveal'; which: number }
  | { type: 'close' };

/** What changes the state: the Regia's own commands, and the projection's requests once it accepts them. */
export type PresenterCommand =
  | { type: 'go'; delta: number }
  | { type: 'goTo'; slideId: string }
  | { type: 'black'; on?: boolean }
  | { type: 'scale'; delta: number }
  | { type: 'zoom'; which: number }
  | { type: 'zoomNext' }
  | { type: 'reveal'; which: number }
  | { type: 'revealAll' }
  | { type: 'vote'; which: number; delta: number }
  /** The pause on the wall: a phase, or without one the next (slide, question, answer, slide). */
  | { type: 'pause'; phase?: PausePhase }
  /** The deck changed (edited live): follow the same slide, or the one now in its place. */
  | { type: 'sync' };

const shownSlides = (deck: LessonDeck): Slide[] => deck.slides.filter((s) => !s.hidden);

/** How many things the game of a slide has to turn. */
function gameSize(slide: Slide | undefined): number {
  const game = slide?.game;
  if (!game) return 0;
  if (game.kind === 'cards') return game.cards.length;
  if (game.kind === 'timeline') return game.stops.length;
  if (game.kind === 'points') return game.points.length;
  return 0;
}

/** The game as a slide starts it: the timeline with its first stop shown (the teacher, 28/09). */
function freshGame(slide: Slide | undefined): GameState {
  return slide?.game?.kind === 'timeline' && slide.game.stops.length > 0
    ? { revealed: [0], votes: [] }
    : { revealed: [], votes: [] };
}

/** On the slide at `index` of `shown`, with zoom and game reset. */
function onSlide(state: PresenterState, shown: Slide[], index: number): PresenterState {
  const slide = shown[index];
  return {
    ...state,
    index,
    slideId: slide?.id ?? null,
    zoom: 0,
    game: freshGame(slide),
    pause: 'off',
  };
}

export function initialPresenterState(deck: LessonDeck, scale = 1): PresenterState {
  const base: PresenterState = {
    index: 0,
    slideId: null,
    black: false,
    scale: clampScale(scale),
    zoom: 0,
    game: { revealed: [], votes: [] },
    pause: 'off',
  };
  return onSlide(base, shownSlides(deck), 0);
}

function clampScale(scale: number): number {
  const value = Number.isFinite(scale) ? scale : 1;
  return Math.round(Math.min(SCALE_MAX, Math.max(SCALE_MIN, value)) * 100) / 100;
}

/** Where the state is in `shown`: its slide by id, or the one now at its place. */
function locate(state: PresenterState, shown: Slide[]): number {
  const byId = state.slideId === null ? -1 : shown.findIndex((s) => s.id === state.slideId);
  if (byId >= 0) return byId;
  return Math.min(Math.max(0, state.index), Math.max(0, shown.length - 1));
}

/**
 * The next state. A change of slide resets zoom and game (otherwise the next slide would reach the wall
 * as a photograph without title); black and text size belong to the room and stay. A command that changes
 * nothing returns the same state, so the Regia does not send it again.
 */
export function reducePresenter(
  state: PresenterState,
  command: PresenterCommand,
  deck: LessonDeck,
): PresenterState {
  const shown = shownSlides(deck);
  const index = locate(state, shown);
  const here = shown[index];
  // The deck under the state changed: follow it before anything else. The same slide at another place
  // (an edit before it) keeps its zoom and its game; only another slide starts fresh.
  const sameSlide = (here?.id ?? null) === state.slideId;
  const images = here?.images.length ?? 0;
  // The pause went away under the wall: back to the slide.
  const pause: PausePhase = here?.pause ? state.pause : 'off';
  const current = !sameSlide
    ? onSlide(state, shown, index)
    : index === state.index && state.zoom <= images && pause === state.pause
      ? state
      : { ...state, index, zoom: state.zoom <= images ? state.zoom : 0, pause };

  switch (command.type) {
    case 'sync':
      return current;
    case 'go': {
      if (shown.length === 0) return current;
      const target = Math.min(shown.length - 1, Math.max(0, index + Math.round(command.delta)));
      return target === index ? current : onSlide(current, shown, target);
    }
    case 'goTo': {
      const at = deck.slides.findIndex((s) => s.id === command.slideId);
      if (at < 0) return current;
      // A hidden slide: the next one shown, or the last shown before it.
      const after = deck.slides.slice(at).find((s) => !s.hidden);
      const before = [...deck.slides.slice(0, at)].reverse().find((s) => !s.hidden);
      const slide = after ?? before;
      if (!slide) return current;
      const target = shown.indexOf(slide);
      return target === index && current.slideId === slide.id
        ? current
        : onSlide(current, shown, target);
    }
    case 'black': {
      const black = command.on ?? !current.black;
      return black === current.black ? current : { ...current, black };
    }
    case 'scale': {
      const scale = clampScale(current.scale + command.delta);
      return scale === current.scale ? current : { ...current, scale };
    }
    case 'zoom': {
      const images = here?.images.length ?? 0;
      const which =
        Number.isInteger(command.which) && command.which >= 0 && command.which <= images
          ? command.which
          : 0;
      return which === current.zoom ? current : { ...current, zoom: which };
    }
    case 'zoomNext': {
      const images = here?.images.length ?? 0;
      if (images === 0) return current.zoom === 0 ? current : { ...current, zoom: 0 };
      return { ...current, zoom: (current.zoom + 1) % (images + 1) };
    }
    case 'reveal': {
      const size = gameSize(here);
      if (!Number.isInteger(command.which) || command.which < 0 || command.which >= size)
        return current;
      const revealed = current.game.revealed.includes(command.which)
        ? current.game.revealed.filter((i) => i !== command.which)
        : [...current.game.revealed, command.which].sort((a, b) => a - b);
      return { ...current, game: { ...current.game, revealed } };
    }
    case 'revealAll': {
      const size = gameSize(here);
      if (size === 0) return current;
      const revealed =
        current.game.revealed.length >= size ? [] : Array.from({ length: size }, (_, i) => i);
      return { ...current, game: { ...current.game, revealed } };
    }
    case 'vote': {
      if (here?.game?.kind !== 'cards') return current;
      const size = gameSize(here);
      if (!Number.isInteger(command.which) || command.which < 0 || command.which >= size)
        return current;
      const votes = Array.from({ length: size }, (_, i) => current.game.votes[i] ?? 0);
      votes[command.which] = Math.max(0, (votes[command.which] ?? 0) + Math.round(command.delta));
      return { ...current, game: { ...current.game, votes } };
    }
    case 'pause': {
      if (!here?.pause) return current;
      const next =
        command.phase ??
        PAUSE_PHASES[(PAUSE_PHASES.indexOf(current.pause) + 1) % PAUSE_PHASES.length];
      if (!next || !(PAUSE_PHASES as readonly string[]).includes(next)) return current;
      return next === current.pause ? current : { ...current, pause: next };
    }
    default:
      return current;
  }
}

/**
 * What the Regia does with a message of the projection: a request becomes a proposal it may apply with
 * `reducePresenter` (it decides, the wall never does); `reply` asks it to send the state now; `beat` says
 * the projection is alive (any message proves it) or gone.
 */
export interface RegiaReceipt {
  proposal: PresenterCommand | null;
  reply: boolean;
  beat: 'alive' | 'gone';
}

export function regiaReceive(message: FromProjector): RegiaReceipt {
  switch (message.type) {
    case 'ask':
      return { proposal: null, reply: true, beat: 'alive' };
    case 'present':
      return { proposal: null, reply: false, beat: 'alive' };
    case 'close':
      return { proposal: null, reply: false, beat: 'gone' };
    case 'go':
    case 'scale':
      return {
        proposal: { type: message.type, delta: message.delta },
        reply: false,
        beat: 'alive',
      };
    case 'zoom':
    case 'reveal':
      return {
        proposal: { type: message.type, which: message.which },
        reply: false,
        beat: 'alive',
      };
    default:
      return { proposal: null, reply: false, beat: 'alive' };
  }
}

/** What the projection shows: the last state the Regia sent, and whether the Regia is there. */
export interface ProjectorView {
  state: PresenterState | null;
  /** `waiting`: «in attesa della Regia»; `closed`: the Regia said «chiudo». */
  regia: 'waiting' | 'connected' | 'closed';
}

/** The projection only ever takes the state from the Regia; its own requests change nothing here. */
export function projectorReceive(
  view: ProjectorView | null,
  message: FromRegia | null,
): ProjectorView {
  const current: ProjectorView = view ?? { state: null, regia: 'waiting' };
  if (!message) return current;
  if (message.type === 'close') return { state: current.state, regia: 'closed' };
  return { state: message.state, regia: 'connected' };
}

export interface HeartbeatTimings {
  silenceMs: number;
}

/** «proiettore collegato» or «proiettore spento»: the last heartbeat is at most `silenceMs` old. */
export function linkStatus(
  lastBeat: number | null,
  now: number,
  timings: HeartbeatTimings = { silenceMs: SILENCE_MS },
): 'connected' | 'off' {
  return lastBeat !== null && now - lastBeat <= timings.silenceMs ? 'connected' : 'off';
}

// --- Reading the channel: another window of the same origin may send anything ---

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isIndex = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

export function parseFromProjector(data: unknown): FromProjector | null {
  if (!isRecord(data)) return null;
  switch (data.type) {
    case 'ask':
    case 'present':
    case 'close':
      return { type: data.type };
    case 'go':
    case 'scale':
      return isFiniteNumber(data.delta) ? { type: data.type, delta: data.delta } : null;
    case 'zoom':
    case 'reveal':
      return isIndex(data.which) ? { type: data.type, which: data.which } : null;
    default:
      return null;
  }
}

function parseState(v: unknown): PresenterState | null {
  if (!isRecord(v) || !isRecord(v.game)) return null;
  const { index, slideId, black, scale, zoom, pause } = v;
  const { revealed, votes } = v.game;
  if (!isIndex(index) || !isIndex(zoom) || typeof black !== 'boolean' || !isFiniteNumber(scale))
    return null;
  if (slideId !== null && typeof slideId !== 'string') return null;
  // A Regia of before the pause phases sends none, a newer one may send a phase this version does not
  // know: both read as `off`, so an answer is never shown by mistake.
  if (pause !== undefined && typeof pause !== 'string') return null;
  if (!Array.isArray(revealed) || !revealed.every(isIndex)) return null;
  if (!Array.isArray(votes) || !votes.every(isIndex)) return null;
  return {
    index,
    slideId,
    black,
    scale: clampScale(scale),
    zoom,
    game: { revealed: [...revealed], votes: [...votes] },
    pause: pause === 'question' || pause === 'answer' ? pause : 'off',
  };
}

/** Only the known fields of the state pass: nothing else the Regia (or anyone) put in the message. */
export function parseFromRegia(data: unknown): FromRegia | null {
  if (!isRecord(data)) return null;
  if (data.type === 'close') return { type: 'close' };
  if (data.type !== 'state') return null;
  const state = parseState(data.state);
  return state ? { type: 'state', state } : null;
}
