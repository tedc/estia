import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from './contrast';
import { LESSON_THEMES, readTheme, THEMES, themeVariables, ZOOM_COLORS } from './themes';

/** WCAG 2.1: text 4.5:1 (1.4.3), large text and the marks of the interface 3:1 (1.4.11). */
const TEXT = 4.5;
const MARK = 3;

describe('the three themes of the wall', () => {
  it('are Lavagna, Chiara and Alto contrasto', () => {
    expect(LESSON_THEMES.map((t) => THEMES[t].label)).toEqual([
      'Lavagna',
      'Chiara',
      'Alto contrasto',
    ]);
  });

  for (const id of LESSON_THEMES) {
    const c = THEMES[id].colors;
    it(`${THEMES[id].label}: text at least 4.5:1, marks and controls at least 3:1`, () => {
      for (const ink of [c.text, c.soft, c.label])
        expect(contrast(ink, c.bg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(c.controlText, c.controlBg)).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(c.mark, c.bg)).toBeGreaterThanOrEqual(MARK);
      expect(contrast(c.controlBorder, c.bg)).toBeGreaterThanOrEqual(MARK);
      expect(contrast(c.focus, c.bg)).toBeGreaterThanOrEqual(MARK);
      expect(contrast(c.focus, c.controlBg)).toBeGreaterThanOrEqual(MARK);
      // The text of the controls sits on the canvas when the control is light: still readable.
      expect(contrast(c.controlBorder, c.controlBg)).toBeGreaterThanOrEqual(MARK);
    });
  }

  it('the orange on the board green is only a mark, never the colour of a text', () => {
    const lavagna = THEMES.lavagna.colors;
    expect(contrast(lavagna.mark, lavagna.bg)).toBeLessThan(TEXT);
    for (const ink of [lavagna.text, lavagna.soft, lavagna.label, lavagna.controlText]) {
      expect(ink).not.toBe(lavagna.mark);
    }
    // In the stylesheet the mark colour is never a `color`: only bars and borders.
    const css = readFileSync(new URL('../app/wall.css', import.meta.url), 'utf8');
    expect(css).toContain('var(--wall-mark)');
    expect(css).not.toMatch(/(^|[\s;{])color:\s*var\(--wall-mark\)/);
  });

  it('the zoom and the black screen are the same in every theme, and readable', () => {
    expect(contrast(ZOOM_COLORS.text, ZOOM_COLORS.bg)).toBeGreaterThanOrEqual(TEXT);
    expect(contrast(ZOOM_COLORS.soft, ZOOM_COLORS.bg)).toBeGreaterThanOrEqual(TEXT);
  });

  it('reads an unknown theme as Lavagna, and gives every colour as a variable', () => {
    expect(readTheme('chiara')).toBe('chiara');
    expect(readTheme('fluo')).toBe('lavagna');
    expect(readTheme(3)).toBe('lavagna');
    expect(Object.keys(themeVariables('chiara'))).toHaveLength(9);
  });

  it('measures contrast as WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
    expect(() => contrast('rosso', '#ffffff')).toThrow();
  });
});
