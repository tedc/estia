import { SCALE_STEP } from '@registro/lesson-deck';

/**
 * The keys of the Regia (LEZ-10, plan docs/plans/2026-11-21-lezioni.md §7 and §8), those of arthistory:
 * arrows, Spazio, Home, End, B, P, S, V, I, +, −, Esc; D turns the pause (the domanda, then its answer) and
 * ? lists them. They act only while the Regia has the focus and never in a field or a dialog (the same
 * `keyBelongsToTarget` of the projection); those of a single character can be turned off (WCAG 2.1.4).
 * The dialog `?` and `/aiuto/` list exactly this table.
 */
export type RegiaAction =
  | { type: 'go'; delta: number }
  | { type: 'first' }
  | { type: 'last' }
  | { type: 'black' }
  | { type: 'projection' }
  | { type: 'solo' }
  | { type: 'view' }
  | { type: 'zoom' }
  | { type: 'pause' }
  | { type: 'scale'; delta: number }
  | { type: 'escape' }
  | { type: 'help' };

export interface RegiaKey {
  keys: readonly string[];
  label: string;
  what: string;
  single: boolean;
  action: RegiaAction;
}

export const REGIA_KEYS: readonly RegiaKey[] = [
  {
    keys: ['ArrowRight', 'ArrowDown', 'PageDown'],
    label: '→ ↓ Pagina giù',
    what: 'Slide successiva',
    single: false,
    action: { type: 'go', delta: 1 },
  },
  {
    keys: [' '],
    label: 'Spazio',
    what: 'Slide successiva',
    single: true,
    action: { type: 'go', delta: 1 },
  },
  {
    keys: ['ArrowLeft', 'ArrowUp', 'PageUp'],
    label: '← ↑ Pagina su',
    what: 'Slide precedente',
    single: false,
    action: { type: 'go', delta: -1 },
  },
  {
    keys: ['Home'],
    label: 'Inizio',
    what: 'Prima slide',
    single: false,
    action: { type: 'first' },
  },
  { keys: ['End'], label: 'Fine', what: 'Ultima slide', single: false, action: { type: 'last' } },
  {
    keys: ['b', 'B'],
    label: 'B',
    what: 'Schermo nero sul muro, o lo riaccende',
    single: true,
    action: { type: 'black' },
  },
  {
    keys: ['p', 'P'],
    label: 'P',
    what: 'Apre la proiezione, o la porta avanti',
    single: true,
    action: { type: 'projection' },
  },
  {
    keys: ['s', 'S'],
    label: 'S',
    what: 'Solo slide: la Regia diventa la proiezione pulita, per uno schermo solo',
    single: true,
    action: { type: 'solo' },
  },
  {
    keys: ['v', 'V'],
    label: 'V',
    what: 'Nel gobbo: testo di studio o parlato',
    single: true,
    action: { type: 'view' },
  },
  {
    keys: ['i', 'I'],
    label: 'I',
    what: 'Zoom: l’immagine, poi i dettagli uno per uno, poi la slide intera',
    single: true,
    action: { type: 'zoom' },
  },
  {
    keys: ['d', 'D'],
    label: 'D',
    what: 'La pausa sul muro: la domanda, poi la risposta, poi la slide',
    single: true,
    action: { type: 'pause' },
  },
  {
    keys: ['+', '='],
    label: '+',
    what: 'Testo più grande sul muro (A+)',
    single: true,
    action: { type: 'scale', delta: SCALE_STEP },
  },
  {
    keys: ['-', '_'],
    label: '−',
    what: 'Testo più piccolo sul muro (A−)',
    single: true,
    action: { type: 'scale', delta: -SCALE_STEP },
  },
  {
    keys: ['Escape'],
    label: 'Esc',
    what: 'Chiude lo zoom, poi esce da «Solo slide»',
    single: false,
    action: { type: 'escape' },
  },
  {
    keys: ['?'],
    label: '?',
    what: 'Apre questo elenco dei tasti',
    single: true,
    action: { type: 'help' },
  },
];

/** What a key does in the Regia, or null: with `singleKeys` off the keys of one character do nothing. */
export function regiaAction(key: string, singleKeys = true): RegiaAction | null {
  const entry = REGIA_KEYS.find((k) => k.keys.includes(key));
  if (!entry || (entry.single && !singleKeys)) return null;
  return entry.action;
}
