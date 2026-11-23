import { type FromProjector, SCALE_STEP } from '@registro/lesson-deck';

/**
 * The keys of the projection (plan docs/plans/2026-11-21-lezioni.md §8). Each asks the Regia, none
 * decides; F and ? are the window's own. They act only while the projection has the focus and never
 * inside a field; the ones of a single character (Spazio, F, I, +, −, ?) can be turned off (WCAG 2.1.4), the
 * arrows and the page keys stay (they are not characters). The help lists exactly this table.
 */
export type WallAction = FromProjector | { type: 'fullscreen' } | { type: 'help' };

export interface WallKey {
  /** The values of `KeyboardEvent.key` it answers. */
  keys: readonly string[];
  /** How the help writes it. */
  label: string;
  what: string;
  /** A single character: off when the teacher turns the single-key shortcuts off. */
  single: boolean;
  action: (zoom: number) => WallAction;
}

export const WALL_KEYS: readonly WallKey[] = [
  {
    keys: ['ArrowRight', 'ArrowDown', 'PageDown'],
    label: '→ ↓ Pagina giù',
    what: 'Chiede alla Regia la slide successiva',
    single: false,
    action: () => ({ type: 'go', delta: 1 }),
  },
  {
    keys: [' '],
    label: 'Spazio',
    what: 'Chiede alla Regia la slide successiva',
    single: true,
    action: () => ({ type: 'go', delta: 1 }),
  },
  {
    keys: ['ArrowLeft', 'ArrowUp', 'PageUp'],
    label: '← ↑ Pagina su',
    what: 'Chiede alla Regia la slide precedente',
    single: false,
    action: () => ({ type: 'go', delta: -1 }),
  },
  {
    keys: ['+', '='],
    label: '+',
    what: 'Chiede il testo più grande',
    single: true,
    action: () => ({ type: 'scale', delta: SCALE_STEP }),
  },
  {
    keys: ['-', '_'],
    label: '−',
    what: 'Chiede il testo più piccolo',
    single: true,
    action: () => ({ type: 'scale', delta: -SCALE_STEP }),
  },
  {
    keys: ['i', 'I'],
    label: 'I',
    what: 'Chiede l’immagine grande, o di tornare alla slide',
    single: true,
    action: (zoom) => ({ type: 'zoom', which: zoom ? 0 : 1 }),
  },
  {
    keys: ['f', 'F'],
    label: 'F',
    what: 'Schermo intero, o esce dallo schermo intero',
    single: true,
    action: () => ({ type: 'fullscreen' }),
  },
  {
    keys: ['?'],
    label: '?',
    what: 'Apre questo elenco dei tasti',
    single: true,
    action: () => ({ type: 'help' }),
  },
];

/** What a key asks, or null: with `singleKeys` off the keys of one character do nothing. */
export function wallAction(key: string, zoom: number, singleKeys = true): WallAction | null {
  const entry = WALL_KEYS.find((k) => k.keys.includes(key));
  if (!entry || (entry.single && !singleKeys)) return null;
  return entry.action(zoom);
}

const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', ' ', 'Home', 'End'];

/** A key typed in a field, a control or a dialog is theirs, not the projection's. */
export function keyBelongsToTarget(target: EventTarget | null, key: string): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as Element;
  if (el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return true;
  // A button answers its own Enter and Space.
  if ((key === ' ' || key === 'Enter') && el.closest('button, a[href]') !== null) return true;
  // The text of a slide that scrolls (enlarged in class) scrolls with its keys while it has the focus.
  return SCROLL_KEYS.includes(key) && el.closest('[data-wall-scroll]') !== null;
}

export const SINGLE_KEYS_STORAGE = 'estia-lezioni:tasti-singoli';
