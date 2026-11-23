import { fromFile, type LessonDeck } from '@registro/lesson-deck';
import type { KeyStore } from './room';

/**
 * Where the Regia was, kept for the tab (`sessionStorage`) under its channel: a reload in the middle of
 * the lesson (a slip of the finger, the browser that restarts the page) comes back to the same slide,
 * with the lesson clock where it was and the file the teacher had opened, instead of putting slide 1 of
 * the invented lesson on the wall in front of the class. The notes stay in this tab: nothing goes to
 * the wall from here, only through `wallDeck` as always.
 */

const SESSION_PREFIX = 'estia-lezioni:regia:';

export interface RegiaSession {
  /** The slide on the wall. */
  slideId: string | null;
  /** When the lesson started (the first action), or null. */
  started: number | null;
  /** The lesson opened from a file in this tab; null when it came from the address (demo or Scrivi). */
  deck: LessonDeck | null;
}

export function sessionKey(channel: string): string {
  return `${SESSION_PREFIX}${channel}`;
}

/** The session of a channel, or null: anything broken reads as nothing (the Regia starts afresh). */
export function loadSession(store: KeyStore | null, channel: string): RegiaSession | null {
  let text: string | null = null;
  try {
    text = store?.getItem(sessionKey(channel)) ?? null;
  } catch {
    return null;
  }
  if (!text) return null;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const raw = data as { slideId?: unknown; started?: unknown; deck?: unknown };
  const slideId = typeof raw.slideId === 'string' ? raw.slideId : null;
  const started =
    typeof raw.started === 'number' && Number.isFinite(raw.started) ? raw.started : null;
  let deck: LessonDeck | null = null;
  if (raw.deck !== undefined && raw.deck !== null) {
    // Read again as a file: what the tab kept passes the same checks as a file opened by hand.
    const read = fromFile(raw.deck);
    deck = read.ok ? read.deck : null;
  }
  return { slideId, started, deck };
}

/** Keeps the session; a full or refusing store keeps what it can (the deck is the large part). */
export function saveSession(store: KeyStore | null, channel: string, session: RegiaSession): void {
  const key = sessionKey(channel);
  try {
    store?.setItem(key, JSON.stringify(session));
  } catch {
    try {
      store?.setItem(key, JSON.stringify({ ...session, deck: null }));
    } catch {
      // A browser that keeps nothing: a reload starts the lesson again.
    }
  }
}
