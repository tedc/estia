import { describe, expect, it } from 'vitest';
import { demoDeck } from '../demo';
import type { KeyStore } from './room';
import { loadSession, saveSession, sessionKey } from './session';

function memory(limit = Number.POSITIVE_INFINITY): KeyStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limit) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
  };
}

describe('the session of the Regia, for a reload in the middle of the lesson', () => {
  it('comes back with the slide, the clock and the file opened, per channel', () => {
    const store = memory();
    const deck = demoDeck();
    saveSession(store, 'regia-a', { slideId: 'facciata', started: 1000, deck });
    expect(loadSession(store, 'regia-a')).toEqual({ slideId: 'facciata', started: 1000, deck });
    expect(loadSession(store, 'regia-b')).toBeNull();
    expect(sessionKey('regia-a')).toBe('estia-lezioni:regia:regia-a');
  });

  it('reads a broken session as none, and a broken deck as no deck', () => {
    const store = memory();
    store.setItem(sessionKey('x'), '{rotto');
    expect(loadSession(store, 'x')).toBeNull();
    store.setItem(
      sessionKey('x'),
      JSON.stringify({ slideId: 3, started: 'ieri', deck: { format: 9 } }),
    );
    expect(loadSession(store, 'x')).toEqual({ slideId: null, started: null, deck: null });
  });

  it('a full store keeps at least the slide; a refusing one does not stop the lesson', () => {
    const small = memory(200);
    saveSession(small, 'a', { slideId: 'facciata', started: 5, deck: demoDeck() });
    expect(loadSession(small, 'a')).toEqual({ slideId: 'facciata', started: 5, deck: null });
    const refusing: KeyStore = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(loadSession(refusing, 'a')).toBeNull();
    expect(() =>
      saveSession(refusing, 'a', { slideId: null, started: null, deck: null }),
    ).not.toThrow();
  });
});
