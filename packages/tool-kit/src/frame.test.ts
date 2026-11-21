import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The frame every tool shares: what axe cannot see in the styles (A11Y-12).
const css = readFileSync(new URL('./frame.css', import.meta.url), 'utf8');

describe('the frame of the tools', () => {
  it('marks the current page with an accent bar, not by tint alone', () => {
    const rule = /\.tool-nav a\[aria-current="page"\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toMatch(/box-shadow: inset 0 -2px 0 var\(--accent\)/);
  });
});
