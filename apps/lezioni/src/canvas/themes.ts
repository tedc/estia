/**
 * The three themes of the wall (plan docs/plans/2026-11-21-lezioni.md §8, LEZ-8): Lavagna, Chiara and
 * Alto contrasto. The colours are data, here only: the canvas sets them as CSS variables, and
 * `themes.test.ts` measures every pair (text at least 4.5:1, large text and the marks of the interface
 * at least 3:1). The orange of arthistory stays on the board green only as `mark`, which is never text.
 */

export const LESSON_THEMES = ['lavagna', 'chiara', 'alto-contrasto'] as const;
export type LessonTheme = (typeof LESSON_THEMES)[number];
export const DEFAULT_THEME: LessonTheme = 'lavagna';

export interface ThemeColors {
  /** The canvas. */
  bg: string;
  /** Titles and the text of the slide. */
  text: string;
  /** The second voice: card fields, «Oggi», «Altre materie». Still text: 4.5:1. */
  soft: string;
  /** The small labels before «Oggi» and «Altre materie»: text, 4.5:1. */
  label: string;
  /** Signs that are not text (the dash of a key point, the frame of a detail): 3:1. */
  mark: string;
  /** The controls on the wall: their text on their background, their border on the canvas. */
  controlBg: string;
  controlText: string;
  controlBorder: string;
  /** The focus ring of the controls: 3:1 on the canvas. */
  focus: string;
}

export interface ThemeInfo {
  id: LessonTheme;
  label: string;
  colors: ThemeColors;
}

export const THEMES: Record<LessonTheme, ThemeInfo> = {
  lavagna: {
    id: 'lavagna',
    label: 'Lavagna',
    colors: {
      bg: '#0b4a30',
      text: '#ffffff',
      soft: '#d6e8dc',
      label: '#d6e8dc',
      mark: '#ec6a1a',
      controlBg: '#06301f',
      controlText: '#ffffff',
      controlBorder: '#8fb8a0',
      focus: '#ffffff',
    },
  },
  chiara: {
    id: 'chiara',
    label: 'Chiara',
    colors: {
      bg: '#f7f5ef',
      text: '#1a1a1a',
      soft: '#4a4a46',
      label: '#b4400f',
      mark: '#b4400f',
      controlBg: '#ffffff',
      controlText: '#1a1a1a',
      controlBorder: '#7a7a76',
      focus: '#1f5c4a',
    },
  },
  'alto-contrasto': {
    id: 'alto-contrasto',
    label: 'Alto contrasto',
    colors: {
      bg: '#000000',
      text: '#ffffff',
      soft: '#ffffff',
      label: '#ffd400',
      mark: '#ffd400',
      controlBg: '#000000',
      controlText: '#ffffff',
      controlBorder: '#ffffff',
      focus: '#ffd400',
    },
  },
};

/** The wall behind a zoomed image and the black screen: the frame disappears, in every theme. */
export const ZOOM_COLORS = { bg: '#000000', text: '#ffffff', soft: '#d9d9d9' } as const;

/** A theme read from a message or a setting: an unknown value is the default one. */
export function readTheme(value: unknown): LessonTheme {
  return typeof value === 'string' && (LESSON_THEMES as readonly string[]).includes(value)
    ? (value as LessonTheme)
    : DEFAULT_THEME;
}

/** The CSS variables of a theme, for the `style` of the canvas. */
export function themeVariables(theme: LessonTheme): Record<string, string> {
  const c = THEMES[theme].colors;
  return {
    '--wall-bg': c.bg,
    '--wall-text': c.text,
    '--wall-soft': c.soft,
    '--wall-label': c.label,
    '--wall-mark': c.mark,
    '--wall-control-bg': c.controlBg,
    '--wall-control-text': c.controlText,
    '--wall-control-border': c.controlBorder,
    '--wall-focus': c.focus,
  };
}
