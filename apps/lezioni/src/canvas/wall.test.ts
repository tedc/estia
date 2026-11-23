import { ProjectedDeckSchema } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { demoDeck } from '../demo';
import { channelName, parseToWall } from './channel';
import { wallDeck } from './wall';

describe('the presentation the wall receives', () => {
  it('has no notes, no hidden slides, and only the card fields the template projects', () => {
    const deck = wallDeck(demoDeck());
    const json = JSON.stringify(deck);
    expect(json).not.toContain('Testo di studio');
    expect(json).not.toContain('Nota della Regia');
    expect(json).not.toContain('Slide nascosta');
    const card = deck.slides.find((s) => s.id === 'facciata')?.card;
    // «Opera» of storia-arte: the description is for the Regia and the handout.
    expect(card?.fields).toEqual({
      title: 'Pieve di Valle Verde',
      author: 'Maestranze inventate',
      date: 'XII secolo',
      location: 'Valle Verde',
    });
    expect(ProjectedDeckSchema.safeParse(deck).success).toBe(true);
  });

  it('reads from the channel only a wall deck that passes the strict schema', () => {
    const deck = wallDeck(demoDeck());
    expect(parseToWall({ type: 'deck', deck, theme: 'chiara' })).toEqual({
      type: 'deck',
      deck,
      theme: 'chiara',
    });
    expect(parseToWall({ type: 'deck', deck, theme: 'fluo' })).toMatchObject({ theme: 'lavagna' });
    // A note slipped into a slide, or a deck for students, does not pass.
    const withNotes = structuredClone(deck) as unknown as { slides: Record<string, unknown>[] };
    (withNotes.slides[0] as Record<string, unknown>).notes = { study: 'segreto' };
    expect(parseToWall({ type: 'deck', deck: withNotes, theme: 'chiara' })).toBeNull();
    expect(parseToWall({ type: 'deck', deck: { ...deck, audience: 'students' } })).toBeNull();
    expect(parseToWall({ type: 'close' })).toEqual({ type: 'close' });
    expect(parseToWall('x')).toBeNull();
  });

  it('names one channel per Regia, and refuses a strange key', () => {
    expect(channelName('aula-3')).toBe('estia-lezioni:aula-3');
    expect(channelName(null)).toBe('estia-lezioni:principale');
    expect(channelName('../x y')).toBe('estia-lezioni:principale');
  });
});
