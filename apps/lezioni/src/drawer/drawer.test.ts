import type { Client } from '@registro/client';
import { fillPath } from '@registro/client';
import { emptySlide, type LessonDeck, sampleDeck } from '@registro/lesson-deck';
import { describe, expect, it } from 'vitest';
import { FakeDecks } from '../../e2e/fake-drawer';
import {
  filterDecks,
  hasWork,
  initialChoices,
  markOf,
  resolvedDeck,
  saveDeck,
  sessionDecks,
  storedDeck,
} from './drawer';

/** A client of the register that answers from the drawer in memory, as the API would. */
function register(drawer = new FakeDecks()) {
  const call =
    (method: string) =>
    async (
      template: string,
      init: { path?: Record<string, unknown>; query?: object; body?: unknown } = {},
    ) => {
      const path = fillPath(template, init.path ?? {});
      const query = Object.fromEntries(
        Object.entries(init.query ?? {}).map(([k, v]) => [k, String(v)]),
      );
      const answer = drawer.answer(
        method.toUpperCase(),
        path,
        query,
        (init.body ?? {}) as Record<string, unknown>,
      );
      if (!answer) return { ok: false, status: 404, error: { code: 'not_found', message: '' } };
      return answer.status < 300
        ? { ok: true, status: answer.status, data: answer.body }
        : { ok: false, status: answer.status, ...(answer.body as object) };
    };
  const client = { get: call('get'), post: call('post') } as unknown as Client;
  return { drawer, gateway: sessionDecks(client) };
}

const slideOf = (deck: LessonDeck, id: string) => deck.slides.find((s) => s.id === id);
const withText = (deck: LessonDeck, id: string, text: string): LessonDeck => ({
  ...deck,
  slides: deck.slides.map((s) => (s.id === id ? { ...s, text } : s)),
});

describe('«Lezioni» in the teacher’s drawer (LEZ-7)', () => {
  it('lists the teacher’s presentations with their slides, and the withdrawn ones apart', async () => {
    const { drawer, gateway } = register();
    const a = drawer.add('Il ciclo dell’acqua', sampleDeck(), 'Prime');
    drawer.add('Le stagioni', { ...sampleDeck(), title: 'Le stagioni' });
    a.withdrawn = { reason: 'rifatta da capo' };
    const list = await gateway.decks();
    expect(list.map((d) => d.title)).toEqual(['Le stagioni']);
    expect(list[0]?.slides).toBe(sampleDeck().slides.length);
    const withdrawn = await gateway.decks(true);
    expect(withdrawn[0]).toMatchObject({
      title: 'Il ciclo dell’acqua',
      withdrawal: { reason: 'rifatta da capo' },
    });
    expect(filterDecks(list, 'stagióni').map((d) => d.title)).toEqual(['Le stagioni']);
    expect(filterDecks(list, 'nulla')).toEqual([]);
  });

  it('makes the first save a new item and the next ones versions, with the origin in the deck', async () => {
    const { drawer, gateway } = register();
    const first = await saveDeck(gateway, { ...sampleDeck(), title: 'Nuova' });
    expect(first).toMatchObject({ kind: 'saved', created: true, version: 1 });
    if (first.kind !== 'saved') throw new Error('not saved');
    expect(first.deck.deckId).toMatch(/^dwi_/);
    expect(first.deck.basedOn).toBe(1);
    // The version keeps the deck without where it came from.
    expect(drawer.items[0]?.versions[0]?.content).not.toHaveProperty('deckId');
    const again = await saveDeck(gateway, first.deck);
    expect(again).toMatchObject({ kind: 'saved', version: 1, same: true });
    const second = await saveDeck(gateway, withText(first.deck, 's1', 'Un testo nuovo.'));
    expect(second).toMatchObject({ kind: 'saved', version: 2, same: false, mergedWith: null });
    const opened = await gateway.open(first.deck.deckId as string);
    expect(opened).toMatchObject({ deckId: first.deck.deckId, basedOn: 2 });
    expect(slideOf(opened, 's1')?.text).toBe('Un testo nuovo.');
  });

  it('takes the register’s merge when another version changed other slides', async () => {
    const { drawer, gateway } = register();
    const item = drawer.add('Il ciclo', sampleDeck());
    const page = await gateway.open(item.id);
    drawer.saveElsewhere(item.id, withText(sampleDeck(), 's2', 'Scritto in un’altra scheda.'));
    const outcome = await saveDeck(gateway, withText(page, 's1', 'Scritto qui.'));
    expect(outcome).toMatchObject({ kind: 'saved', version: 3, mergedWith: 2 });
    if (outcome.kind !== 'saved') throw new Error('not saved');
    expect(slideOf(outcome.deck, 's1')?.text).toBe('Scritto qui.');
    expect(slideOf(outcome.deck, 's2')?.text).toBe('Scritto in un’altra scheda.');
    expect(outcome.deck.basedOn).toBe(3);
  });

  it('asks field by field when the same field changed on both sides, and saves the choices', async () => {
    const { drawer, gateway } = register();
    const item = drawer.add('Il ciclo', sampleDeck());
    const page = await gateway.open(item.id);
    drawer.saveElsewhere(item.id, withText(sampleDeck(), 's1', 'L’altra versione.'));
    const outcome = await saveDeck(gateway, withText(page, 's1', 'La mia versione.'));
    expect(outcome.kind).toBe('conflict');
    if (outcome.kind !== 'conflict') throw new Error('no conflict');
    // Nothing was written over.
    expect(drawer.items[0]?.versions).toHaveLength(2);
    const [conflict] = outcome.pending.conflicts;
    expect(conflict).toMatchObject({ id: 's1:text', reason: 'both_changed', chosen: 'mine' });
    expect(conflict?.choices).toEqual(['mine', 'theirs', 'both']);
    expect(initialChoices(outcome.pending.conflicts)).toEqual({ 's1:text': 'mine' });

    const theirs = resolvedDeck(outcome.pending, { 's1:text': 'theirs' });
    expect(theirs).toMatchObject({ deckId: item.id, basedOn: 2 });
    expect(slideOf(theirs, 's1')?.text).toBe('L’altra versione.');
    // «Tutti e due nella regia»: mine on the wall, theirs in the slide's direction notes.
    const both = resolvedDeck(outcome.pending, { 's1:text': 'both' });
    expect(slideOf(both, 's1')?.text).toBe('La mia versione.');
    expect(slideOf(both, 's1')?.notes.private.direction).toContain('L’altra versione.');
    const saved = await saveDeck(gateway, both);
    expect(saved).toMatchObject({ kind: 'saved', version: 3, mergedWith: null });
  });

  it('never drops an image the teacher picked: removing it on one side is asked', async () => {
    const { drawer, gateway } = register();
    const picked: LessonDeck = {
      ...sampleDeck(),
      slides: [
        {
          ...emptySlide('p1'),
          title: 'Con la foto',
          images: [
            {
              source: 'url',
              ref: 'https://example.org/foto-inventata.jpg',
              caption: 'Una foto inventata',
              pickedBy: 'teacher',
              licence: 'own',
              basis: 'licence',
              origin: 'teacher_photo',
              author: '',
              attribution: '',
              citation: '',
            },
          ],
        },
      ],
    };
    const item = drawer.add('Con la foto', picked);
    const page = await gateway.open(item.id);
    drawer.saveElsewhere(item.id, { ...picked, title: 'Cambiato altrove' });
    const outcome = await saveDeck(gateway, {
      ...page,
      slides: page.slides.map((s) => ({ ...s, images: [] })),
    });
    expect(outcome.kind).toBe('conflict');
    if (outcome.kind !== 'conflict') throw new Error('no conflict');
    expect(outcome.pending.conflicts.map((c) => c.reason)).toContain('teacher_image_removed');
    expect(slideOf(resolvedDeck(outcome.pending, {}), 'p1')?.images).toHaveLength(1);
  });

  it('duplicates, renames and withdraws with a reason; a withdrawn one says so on save', async () => {
    const { drawer, gateway } = register();
    const item = drawer.add('Il ciclo', sampleDeck());
    const copy = await gateway.duplicate(item.id, 'Il ciclo (copia)');
    expect(copy.version).toBe(1);
    await gateway.rename(copy.id, 'Il ciclo, seconda');
    expect(drawer.items[1]?.title).toBe('Il ciclo, seconda');
    const page = await gateway.open(item.id);
    await gateway.withdraw(item.id, 'non serve più');
    await expect(saveDeck(gateway, withText(page, 's1', 'x'))).rejects.toThrow(/ritirata/);
  });

  it('keeps out of a version where the deck came from; a mark says what was saved', () => {
    const deck = { ...sampleDeck(), deckId: 'dwi_1', basedOn: 4 };
    expect(storedDeck(deck)).not.toHaveProperty('deckId');
    expect(storedDeck(deck)).not.toHaveProperty('basedOn');
    expect(markOf(deck)).toBe(markOf({ ...deck }));
    expect(markOf(deck)).not.toBe(markOf(withText(deck, 's1', 'altro')));
    expect(hasWork({ ...sampleDeck(), title: '', slides: [] })).toBe(false);
    expect(hasWork(sampleDeck())).toBe(true);
  });
});
