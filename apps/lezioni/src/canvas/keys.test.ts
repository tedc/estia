import { describe, expect, it } from 'vitest';
import { keyBelongsToTarget, WALL_KEYS, wallAction } from './keys';

describe('the keys of the projection', () => {
  it('ask the Regia and decide nothing', () => {
    expect(wallAction('ArrowRight', 0)).toEqual({ type: 'go', delta: 1 });
    expect(wallAction(' ', 0)).toEqual({ type: 'go', delta: 1 });
    expect(wallAction('PageUp', 0)).toEqual({ type: 'go', delta: -1 });
    expect(wallAction('+', 0)).toMatchObject({ type: 'scale' });
    expect(wallAction('i', 0)).toEqual({ type: 'zoom', which: 1 });
    expect(wallAction('I', 2)).toEqual({ type: 'zoom', which: 0 });
    expect(wallAction('f', 0)).toEqual({ type: 'fullscreen' });
    expect(wallAction('?', 0)).toEqual({ type: 'help' });
    expect(wallAction('x', 0)).toBeNull();
  });

  it('turned off, the keys of one character do nothing and the arrows stay (WCAG 2.1.4)', () => {
    for (const k of WALL_KEYS) {
      for (const key of k.keys) {
        const single = key.length === 1;
        expect(k.single).toBe(single);
        expect(wallAction(key, 0, false) === null).toBe(single);
      }
    }
  });

  it('every key has its line in the help', () => {
    for (const k of WALL_KEYS) {
      expect(k.label).not.toBe('');
      expect(k.what).not.toBe('');
    }
  });
});

describe('a key in a field or a dialog', () => {
  const el = (selectors: string[]) =>
    ({
      closest: (s: string) => (selectors.some((x) => s.includes(x)) ? {} : null),
    }) as unknown as EventTarget;
  it('belongs to it, not to the projection', () => {
    expect(keyBelongsToTarget(el(['input']), 'f')).toBe(true);
    expect(keyBelongsToTarget(el(['[role="dialog"]']), 'ArrowRight')).toBe(true);
    expect(keyBelongsToTarget(el(['button']), ' ')).toBe(true);
    expect(keyBelongsToTarget(el(['button']), 'ArrowRight')).toBe(false);
    expect(keyBelongsToTarget(el([]), 'f')).toBe(false);
    expect(keyBelongsToTarget(null, 'f')).toBe(false);
    // The text that scrolls keeps its scrolling keys; the side arrows still ask the Regia.
    expect(keyBelongsToTarget(el(['[data-wall-scroll]']), 'ArrowDown')).toBe(true);
    expect(keyBelongsToTarget(el(['[data-wall-scroll]']), 'ArrowRight')).toBe(false);
  });
});
