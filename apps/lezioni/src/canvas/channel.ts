import { ProjectedDeckSchema } from '@registro/contracts';
import {
  type FromProjector,
  type FromRegia,
  type ProjectedDeck,
  parseFromRegia,
} from '@registro/lesson-deck';
import { type LessonTheme, readTheme } from './themes';

/**
 * The channel between the Regia and the projection (a BroadcastChannel of the same origin). The
 * messages of `packages/lesson-deck` carry the state; this app adds one: the presentation already
 * projected for the wall (`projectDeck(deck, 'wall')`, never the notes) with the theme. Another
 * window may send anything, so every message is read again here: the deck with the strict
 * `ProjectedDeckSchema`, which refuses a key more at any depth (a note slipped in does not pass).
 */

export type WallDeckMessage = { type: 'deck'; deck: ProjectedDeck; theme: LessonTheme };
export type ToWall = FromRegia | WallDeckMessage;

export const DEFAULT_CHANNEL = 'principale';
const CHANNEL_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/** The name of the channel of a projection (`?c=` in its address): one per Regia. */
export function channelName(key: string | null | undefined): string {
  const safe = key && CHANNEL_PATTERN.test(key) ? key : DEFAULT_CHANNEL;
  return `estia-lezioni:${safe}`;
}

export function parseToWall(data: unknown): ToWall | null {
  if (typeof data === 'object' && data !== null && (data as { type?: unknown }).type === 'deck') {
    const { deck, theme } = data as { deck?: unknown; theme?: unknown };
    const parsed = ProjectedDeckSchema.safeParse(deck);
    if (!parsed.success || parsed.data.audience !== 'wall') return null;
    return { type: 'deck', deck: parsed.data as ProjectedDeck, theme: readTheme(theme) };
  }
  return parseFromRegia(data);
}

/** What the wall may say: the messages of the package, nothing more. */
export type FromWall = FromProjector;
