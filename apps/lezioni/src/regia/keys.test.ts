import { describe, expect, it } from 'vitest';
import { REGIA_KEYS, regiaAction } from './keys';

describe('the keys of the Regia', () => {
  it('are those of arthistory, plus D for the pause and ? for the list', () => {
    expect(regiaAction('ArrowRight')).toEqual({ type: 'go', delta: 1 });
    expect(regiaAction(' ')).toEqual({ type: 'go', delta: 1 });
    expect(regiaAction('PageUp')).toEqual({ type: 'go', delta: -1 });
    expect(regiaAction('Home')).toEqual({ type: 'first' });
    expect(regiaAction('End')).toEqual({ type: 'last' });
    expect(regiaAction('b')).toEqual({ type: 'black' });
    expect(regiaAction('P')).toEqual({ type: 'projection' });
    expect(regiaAction('s')).toEqual({ type: 'solo' });
    expect(regiaAction('v')).toEqual({ type: 'view' });
    expect(regiaAction('i')).toEqual({ type: 'zoom' });
    expect(regiaAction('d')).toEqual({ type: 'pause' });
    expect(regiaAction('=')).toMatchObject({ type: 'scale', delta: 0.1 });
    expect(regiaAction('-')).toMatchObject({ type: 'scale', delta: -0.1 });
    expect(regiaAction('Escape')).toEqual({ type: 'escape' });
    expect(regiaAction('?')).toEqual({ type: 'help' });
    expect(regiaAction('x')).toBeNull();
  });

  it('turned off, the keys of one character do nothing; arrows, Home, End and Esc stay (2.1.4)', () => {
    for (const k of REGIA_KEYS) {
      for (const key of k.keys) {
        const single = key.length === 1;
        expect(k.single).toBe(single);
        expect(regiaAction(key, false) === null).toBe(single);
      }
    }
  });

  it('every key has one line in the help, and no key is in two lines', () => {
    const seen = new Set<string>();
    for (const k of REGIA_KEYS) {
      expect(k.label).not.toBe('');
      expect(k.what).not.toBe('');
      for (const key of k.keys) {
        expect(seen.has(key)).toBe(false);
        seen.add(key);
      }
    }
  });
});
