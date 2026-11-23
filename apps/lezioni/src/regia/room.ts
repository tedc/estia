import { SCALE_MAX, SCALE_MIN } from '@registro/lesson-deck';

/**
 * A−/A+ belongs to the room and its projector, not to the slide (arthistory): whether a slide reads from
 * the back of the class one sees only there. So the text size is kept in the browser for each room the
 * teacher names, and comes back the next lesson in that room. Nothing leaves the browser.
 */

export const ROOM_STORAGE = 'estia-lezioni:aula';
const SCALE_PREFIX = 'estia-lezioni:corpo:';
export const DEFAULT_ROOM = 'Aula';

/** The name of a room as a key: trimmed, at most 40 characters, the default when empty. */
export function roomKey(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  return clean || DEFAULT_ROOM;
}

export function scaleKey(room: string): string {
  return `${SCALE_PREFIX}${roomKey(room).toLowerCase()}`;
}

/** The size saved for a room, or 1: a value out of range or not a number reads as 1. */
export function readScale(saved: string | null): number {
  const value = Number(saved);
  if (saved === null || saved === '' || !Number.isFinite(value)) return 1;
  return value >= SCALE_MIN && value <= SCALE_MAX ? value : 1;
}

/** A store that may refuse (a private window): reading gives null, writing does nothing. */
export interface KeyStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadRoomScale(store: KeyStore | null, room: string): number {
  try {
    return readScale(store?.getItem(scaleKey(room)) ?? null);
  } catch {
    return 1;
  }
}

export function saveRoomScale(store: KeyStore | null, room: string, scale: number): void {
  try {
    store?.setItem(scaleKey(room), String(scale));
  } catch {
    // A browser that keeps nothing: the size lasts as long as the lesson.
  }
}
