import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The colours of the register (globals.css), checked as WCAG computes them: what axe cannot see
// (borders of controls, pressed states, the printed sheet). Audit of 20/11, A11Y-3/12/18.
const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');

/** The declarations of the first `:root { … }` after `marker` (or the first of the file). */
function rootAfter(marker?: string): Map<string, string> {
  const from = marker ? css.indexOf(marker) : 0;
  expect(from, marker).toBeGreaterThanOrEqual(0);
  const start = css.indexOf(':root {', from);
  const body = css.slice(start + ':root {'.length, css.indexOf('}', start));
  return new Map(
    [...body.matchAll(/(--[a-z-]+|color-scheme):\s*([^;]+);/g)].map((m) => [
      m[1] as string,
      (m[2] as string).replace(/\s+/g, ' ').trim(),
    ]),
  );
}

function contrast(a: string, b: string): number {
  const lum = (hex: string) =>
    [1, 3, 5]
      .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * ([0.2126, 0.7152, 0.0722][i] ?? 0), 0);
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const light = rootAfter();
const dark = rootAfter('@media (prefers-color-scheme: dark)');
const print = rootAfter('@media print');

describe('the theme of the register', () => {
  it('draws fields, boxes and grade cells with a border of at least 3:1 (A11Y-3)', () => {
    for (const theme of [light, dark])
      for (const ground of ['--bg', '--surface'])
        expect(
          contrast(theme.get('--control-border') ?? '', theme.get(ground) ?? ''),
        ).toBeGreaterThanOrEqual(3);
  });

  it('marks pressed choices and the focus with colours of at least 3:1 (A11Y-3, A11Y-12)', () => {
    for (const theme of [light, dark])
      for (const mark of ['--accent', '--green'])
        expect(contrast(theme.get(mark) ?? '', theme.get('--bg') ?? '')).toBeGreaterThanOrEqual(3);
  });

  it('prints with the light colours, whatever the theme of the system (A11Y-18)', () => {
    expect(print.get('color-scheme')).toBe('light');
    expect(Object.fromEntries(print)).toEqual(Object.fromEntries(light));
    // The print block comes after the dark one, so it wins on paper.
    expect(css.indexOf('@media print')).toBeGreaterThan(
      css.indexOf('@media (prefers-color-scheme: dark)'),
    );
    expect(contrast(print.get('--text') ?? '', '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(contrast(print.get('--muted') ?? '', '#ffffff')).toBeGreaterThanOrEqual(4.5);
  });
});
