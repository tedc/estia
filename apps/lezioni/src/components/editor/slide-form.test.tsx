import {
  emptySlide,
  type LessonDeck,
  presetRules,
  type Slide,
  sampleDeck,
} from '@registro/lesson-deck';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoDeck } from '../../demo';
import { newImage } from '../../editor/edit';
import { fieldCandidates, fieldId } from '../../editor/fields';
import { toFix } from '../../editor/to-fix';
import { DeckHeader } from './deck-header';
import { SlideForm } from './slide-form';

/** The ids of the controls the editor draws for a presentation (the heading and every slide). */
function idsOf(deck: LessonDeck): Set<string> {
  const rules = presetRules(deck.preset);
  const html = [
    renderToStaticMarkup(<DeckHeader deck={deck} onChange={() => undefined} />),
    ...deck.slides.map((slide, k) =>
      renderToStaticMarkup(
        <SlideForm slide={slide} position={k + 1} rules={rules} onChange={() => undefined} />,
      ),
    ),
  ].join('');
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1] as string));
  // The heading of the list of slides is drawn by the page around the form.
  ids.add(fieldId(null, 'slides'));
  return ids;
}

/** A lesson that breaks many rules of «storia-arte» on purpose. */
function messyDeck(): LessonDeck {
  const deck = { ...demoDeck(), preset: 'storia-arte', title: '' };
  const slide: Slide = {
    ...emptySlide('x1'),
    section: 'opera',
    title: 'Opera senza scheda completa',
    move: 'teleport',
    keyPoints: ['a'.repeat(300)],
    text: 'b'.repeat(2000),
    card: { template: 'opera', fields: { title: 'Una' } },
    images: [{ ...newImage(), caption: '' }],
    pause: {
      kind: 'closed',
      question: '',
      options: ['uno'],
      correct: null,
      answer: '',
      competence: 'BOH',
    },
  };
  const unknownCard: Slide = { ...emptySlide('x2'), card: { template: 'mappa', fields: {} } };
  return { ...deck, slides: [...deck.slides, slide, unknownCard] };
}

describe('«Da sistemare» reaches a control for every check', () => {
  for (const [name, deck] of [
    ['the sample', sampleDeck()],
    ['the demo', demoDeck()],
    ['a messy lesson', messyDeck()],
  ] as const) {
    it(`on ${name}, every check has a control, and not only the title`, () => {
      const ids = idsOf(deck);
      const checks = toFix(deck, presetRules(deck.preset)).items;
      expect(checks.length).toBeGreaterThan(0);
      for (const check of checks) {
        const candidates = fieldCandidates(check.slideId, check.field);
        const found = candidates.find((id) => ids.has(id));
        expect(found, `${check.code} ${check.field}`).toBeDefined();
        if (check.field && check.field !== 'title' && !check.field.startsWith('game'))
          expect(found, `${check.code} ${check.field}`).not.toBe(candidates.at(-1));
      }
    });
  }

  it('the messy lesson triggers the checks the form must reach', () => {
    const codes = new Set(toFix(messyDeck(), presetRules('storia-arte')).items.map((c) => c.code));
    for (const code of [
      'deck_title_missing',
      'move_unknown',
      'key_point_too_long',
      'text_too_long',
      'card_field_missing',
      'card_template_unknown',
      'image_caption_missing',
      'image_basis_missing',
      'pause_question_missing',
      'pause_closed_incomplete',
      'pause_competence_unknown',
    ] as const)
      expect(codes).toContain(code);
  });
});

describe('the slide form', () => {
  it('writes «Serve per pubblicare» in words on an image without licence, and the caption is required', () => {
    const slide: Slide = {
      ...emptySlide('s1'),
      images: [{ ...newImage(), caption: 'Un disegno' }],
    };
    const html = renderToStaticMarkup(
      <SlideForm
        slide={slide}
        position={1}
        rules={presetRules('generic')}
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('Serve per pubblicare:');
    expect(html).toMatch(/id="f-s1-images-0-caption"[^>]*required/);
    expect(html).toContain('Scelta da te');
  });

  it('keeps a value it does not know, and says so', () => {
    const slide: Slide = { ...emptySlide('s1'), move: 'teleport' };
    const html = renderToStaticMarkup(
      <SlideForm
        slide={slide}
        position={1}
        rules={presetRules('generic')}
        onChange={() => undefined}
      />,
    );
    expect(html).toContain('teleport (valore sconosciuto)');
  });
});
