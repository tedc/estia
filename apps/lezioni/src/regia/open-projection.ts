import { CANVAS } from '../canvas/canvas';

/**
 * «Apri proiezione» (LEZ-10): a window of 1280×720, the size of the canvas. Where the browser offers the
 * Window Management API (`getScreenDetails`, Chromium) and the teacher allows it, the window goes by
 * itself to the screen that is not this one, the projector: only an improvement. A refusal or a missing
 * API opens the plain window, and the teacher drags it, as always. Nothing is guessed.
 */

export interface ScreenArea {
  availLeft: number;
  availTop: number;
  availWidth: number;
  availHeight: number;
}

export interface ScreenDetailsLike {
  screens: readonly ScreenArea[];
  currentScreen: Pick<ScreenArea, 'availLeft' | 'availTop'>;
}

export const PLAIN_FEATURES = `width=${CANVAS.width},height=${CANVAS.height}`;

/** The features of `window.open`: the whole other screen when there is one, otherwise 1280×720. */
export function projectionFeatures(details: ScreenDetailsLike | null): string {
  const other = details?.screens.find(
    (s) =>
      s.availLeft !== details.currentScreen.availLeft ||
      s.availTop !== details.currentScreen.availTop,
  );
  if (!other) return PLAIN_FEATURES;
  return `left=${other.availLeft},top=${other.availTop},width=${other.availWidth},height=${other.availHeight}`;
}

type WithScreens = { getScreenDetails?: () => Promise<ScreenDetailsLike> };

/** Opens the projection, or brings it forward if it is open; returns the window (null when blocked). */
export async function openProjection(url: string, name: string): Promise<Window | null> {
  let details: ScreenDetailsLike | null = null;
  try {
    const api = window as unknown as WithScreens;
    if (typeof api.getScreenDetails === 'function') details = await api.getScreenDetails();
  } catch {
    // Permission refused or the API gone: the plain window.
  }
  const opened = window.open(url, name, projectionFeatures(details));
  opened?.focus();
  return opened;
}
