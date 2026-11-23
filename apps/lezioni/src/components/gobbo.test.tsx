import { presetRules } from '@registro/lesson-deck';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoDeck } from '../demo';
import { gobboPanels } from '../regia/gobbo';
import { Gobbo } from './gobbo';

const deck = demoDeck();
const rules = presetRules(deck.preset);
const slide = (id: string) => {
  const s = deck.slides.find((x) => x.id === id);
  if (!s) throw new Error(id);
  return s;
};
const html = (id: string, view: 'study' | 'spoken' = 'study', pause: 'off' | 'question' = 'off') =>
  renderToStaticMarkup(
    <Gobbo panels={gobboPanels(slide(id), { rules, view, pauseNumber: 1 })} pause={pause} />,
  );
const headings = (markup: string) =>
  [...markup.matchAll(/<h3 class="gobbo-title">(.*?)<\/h3>/g)].map((m) =>
    (m[1] ?? '').replace(/<[^>]+>/g, ''),
  );

describe('the gobbo drawn', () => {
  it('draws the panels of the slide, in order, with their names as headings', () => {
    expect(headings(html('facciata'))).toEqual([
      'Mossa: Osservazione guidata · la classe lavora',
      'Testo di studio',
      'In aula',
      'Il guizzo',
      'Sul libro',
      'Altre materie',
      'Lettura della scheda: Opera',
      'Date',
      'Approfondimenti',
      'Da far esplorare',
      'Collegamenti',
      'Se te lo chiedono',
    ]);
  });

  it('renders the light Markdown of the study text, and never its markup as HTML', () => {
    const markup = html('facciata');
    expect(markup).toContain('<strong>capanna</strong>');
    expect(markup).toContain('<em>');
    expect(markup).toMatch(/<ul><li>/);
    expect(html('apertura')).not.toContain('<script');
  });

  it('Testo/Parlato swaps the text', () => {
    const study = html('facciata');
    const spoken = html('facciata', 'spoken');
    expect(study).toContain('Testo di studio');
    expect(study).not.toContain('Guardate in alto');
    expect(spoken).toContain('Parlato');
    expect(spoken).toContain('Guardate in alto');
    expect(spoken).toMatch(/aria-pressed="true"[^>]*>Parlato/);
  });

  it('opens the resources in a new window, only web addresses', () => {
    const markup = html('facciata');
    expect(markup).toContain('target="_blank" rel="noopener noreferrer"');
    expect(markup).toContain('(si apre in una nuova finestra)');
    expect(markup).not.toContain('javascript:');
  });

  it('shows the pause with its answer and the right option in words', () => {
    const markup = html('pausa', 'study', 'question');
    expect(markup).toContain('Pausa 1 · a scelta');
    expect(markup).toMatch(/gobbo-right[\s\S]*?giusta/);
    expect(markup).toContain('Risposta:');
    expect(markup).toContain('Sul muro: la domanda.');
    expect(markup).toContain('Svela la risposta (D)');
  });

  it('says so when a slide has no notes', () => {
    expect(renderToStaticMarkup(<Gobbo panels={[]} />)).toContain('Nessuna nota per questa slide.');
  });
});
