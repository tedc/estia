import { describe, expect, it } from 'vitest';
import { type KeyStore, loadRoomScale, readScale, roomKey, saveRoomScale, scaleKey } from './room';

function memory(): KeyStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe('the text size of a room', () => {
  it('is kept per room, by its name', () => {
    const store = memory();
    saveRoomScale(store, 'Aula 12', 1.3);
    expect(loadRoomScale(store, ' aula   12 ')).toBe(1.3);
    expect(loadRoomScale(store, 'Laboratorio')).toBe(1);
    expect(scaleKey('')).toBe('estia-lezioni:corpo:aula');
    expect(roomKey('   ')).toBe('Aula');
  });

  it('reads a broken or out of range value as 1', () => {
    expect(readScale(null)).toBe(1);
    expect(readScale('abc')).toBe(1);
    expect(readScale('9')).toBe(1);
    expect(readScale('0.8')).toBe(0.8);
  });

  it('a browser that refuses to keep anything does not stop the lesson', () => {
    const refusing: KeyStore = {
      getItem: () => {
        throw new Error('no');
      },
      setItem: () => {
        throw new Error('no');
      },
    };
    expect(loadRoomScale(refusing, 'Aula')).toBe(1);
    expect(() => saveRoomScale(refusing, 'Aula', 1.2)).not.toThrow();
  });
});
