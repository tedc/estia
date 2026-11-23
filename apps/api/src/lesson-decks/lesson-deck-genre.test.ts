import { LessonDeckFileSchema } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import {
  deckFingerprintText,
  lessonDeckFingerprint,
  mergeLessonDeck,
  storedDeck,
} from './lesson-deck-genre';

const deck = {
  format: 1,
  deckId: 'dwi_abc',
  basedOn: 3,
  title: 'Il Gotico\r\nin Francia',
  summary: '',
  slides: [{ id: 'a1', title: 'Saint-Denis', hidden: false, keyPoints: [] }],
};

/** What a browser does with WebCrypto on the same canonical text (LEZ-4 §1). */
async function browserFingerprint(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

describe('the genre lesson_deck (LEZ-6)', () => {
  it('makes the same fingerprint as the browser', async () => {
    expect(lessonDeckFingerprint(deck)).toBe(await browserFingerprint(deckFingerprintText(deck)));
    expect(lessonDeckFingerprint(deck)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('leaves out where the file came from, defaults and line ends', () => {
    const plain = {
      slides: [{ title: 'Saint-Denis', id: 'a1' }],
      format: 1,
      title: 'Il Gotico\nin Francia',
    };
    expect(lessonDeckFingerprint(plain)).toBe(lessonDeckFingerprint(deck));
    expect(storedDeck(deck)).not.toHaveProperty('deckId');
    expect(storedDeck(deck)).not.toHaveProperty('basedOn');
  });

  it('merges or lists the conflicts', () => {
    const base = {
      format: 1,
      slides: [
        { id: 'a', text: 'x' },
        { id: 'b', text: 'y' },
      ],
    };
    const mine = {
      format: 1,
      slides: [
        { id: 'a', text: 'mia' },
        { id: 'b', text: 'y' },
      ],
    };
    const theirs = {
      format: 1,
      slides: [
        { id: 'a', text: 'x' },
        { id: 'b', text: 'altra' },
      ],
    };
    const merged = mergeLessonDeck(base, mine, theirs);
    expect(merged.ok).toBe(true);
    const slides = merged.ok ? (merged.deck.slides as { id: string; text: string }[]) : [];
    expect(slides.map((x) => [x.id, x.text])).toEqual([
      ['a', 'mia'],
      ['b', 'altra'],
    ]);
    const clash = {
      format: 1,
      slides: [
        { id: 'a', text: 'x' },
        { id: 'b', text: 'mia' },
      ],
    };
    expect(mergeLessonDeck(base, clash, theirs)).toEqual({
      ok: false,
      conflicts: [{ id: 'b:text', slideId: 'b', field: 'text', reason: 'both_changed' }],
    });
  });

  it('validates a deck with LessonDeckSchema of LEZ-1: format 1, slides with ids, once each', () => {
    expect(LessonDeckFileSchema.safeParse(deck).success).toBe(true);
    expect(LessonDeckFileSchema.safeParse({ ...deck, format: 2 }).success).toBe(false);
    expect(
      LessonDeckFileSchema.safeParse({ format: 1, slides: [{ id: 'a' }, { id: 'a' }] }).success,
    ).toBe(false);
    expect(LessonDeckFileSchema.safeParse({ format: 1, slides: [{ title: 'x' }] }).success).toBe(
      false,
    );
    // The same reader as the tool: a text where a text is due, unknown keys dropped.
    expect(
      LessonDeckFileSchema.safeParse({ format: 1, slides: [{ id: 'a', text: 3 }] }).success,
    ).toBe(false);
    expect(storedDeck({ format: 1, extra: 'x', slides: [] })).not.toHaveProperty('extra');
  });
});
