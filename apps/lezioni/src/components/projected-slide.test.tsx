import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { wallDeck } from '../canvas/wall';
import { demoDeck } from '../demo';
import { ProjectedSlideView } from './projected-slide';
import { SlideThumbnail } from './slide-thumbnail';

const deck = wallDeck(demoDeck());
const slide = (id: string) => {
  const found = deck.slides.find((s) => s.id === id);
  if (!found) throw new Error(id);
  return found;
};

/** Every font size the canvas writes: `max(<minimum>px, …)`. */
const minimums = (html: string) =>
  [...html.matchAll(/font-size:max\((\d+)px/g)].map((m) => Number(m[1]));

describe('the slide on the wall', () => {
  it('with an image: the image on the left, details small under it, the text on the right, no credits', () => {
    const html = renderToStaticMarkup(<ProjectedSlideView slide={slide('facciata')} />);
    expect(html).toContain('wall-with-image');
    expect(html.indexOf('class="wall-pictures')).toBeLessThan(html.indexOf('class="wall-text'));
    expect(html.match(/wall-detail/g)).toHaveLength(3); // the row and two details
    expect(html).toContain('alt="La facciata della chiesa inventata, disegnata a linee"');
    expect(html).not.toContain('Disegno inventato'); // the author lives in the credits page
    expect(html).not.toContain('Descrizione per la dispensa');
    expect(html).toContain('Pieve di Valle Verde');
    expect(html).toContain('Oggi');
  });

  it('without an image: the text takes the whole canvas, larger', () => {
    const html = renderToStaticMarkup(<ProjectedSlideView slide={slide('apertura')} />);
    expect(html).toContain('wall-text-only');
    expect(html).not.toContain('wall-pictures');
    expect(html).toContain('calc(60px');
  });

  it('never writes a text below 22 px, nor a title below 34', () => {
    for (const s of deck.slides) {
      for (const pause of ['off', 'question', 'answer'] as const) {
        const html = renderToStaticMarkup(<ProjectedSlideView slide={s} pause={pause} />);
        const sizes = minimums(html);
        expect(sizes.length).toBeGreaterThan(0);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(22);
        expect(html).toMatch(/wall-title" style="font-size:max\(34px/);
      }
    }
  });

  it('shows the pause question, and the answer only once the Regia reveals it', () => {
    const s = slide('pausa');
    const plain = renderToStaticMarkup(<ProjectedSlideView slide={s} />);
    expect(plain).not.toContain('Che cosa sta sopra il portale?');
    const question = renderToStaticMarkup(<ProjectedSlideView slide={s} pause="question" />);
    expect(question).toContain('Che cosa sta sopra il portale?');
    expect(question).toContain('Il campanile');
    expect(question).not.toContain('Il rosone: una finestra');
    expect(question).not.toContain('giusta');
    expect(question).not.toContain('wall-option-right');
    const answer = renderToStaticMarkup(<ProjectedSlideView slide={s} pause="answer" />);
    expect(answer).toContain('Il rosone: una finestra rotonda');
    // The right option says it in words, not only with the colour of its border.
    expect(answer).toMatch(/wall-option-right[\s\S]*?giusta/);
    expect(answer.match(/giusta/g)).toHaveLength(1);
    // A slide without a pause ignores the phase.
    expect(
      renderToStaticMarkup(<ProjectedSlideView slide={slide('apertura')} pause="answer" />),
    ).toBe(renderToStaticMarkup(<ProjectedSlideView slide={slide('apertura')} />));
  });

  it('zoomed: the picture alone with its museum label', () => {
    const html = renderToStaticMarkup(<ProjectedSlideView slide={slide('facciata')} zoom={2} />);
    expect(html).toContain('wall-zoom');
    expect(html).toContain('Dettaglio: il portale');
    expect(html).not.toContain('wall-title');
  });

  it('the thumbnail is the same canvas of 1280×720, scaled with one transform', () => {
    const s = slide('facciata');
    const wall = renderToStaticMarkup(<ProjectedSlideView slide={s} theme="chiara" />);
    const thumb = renderToStaticMarkup(
      <SlideThumbnail slide={s} theme="chiara" width={320} label="Slide 2" />,
    );
    expect(thumb).toContain(wall);
    expect(thumb).toContain('width:1280px;height:720px;transform:scale(0.25)');
    expect(thumb).toContain('Slide 2');
  });
});
