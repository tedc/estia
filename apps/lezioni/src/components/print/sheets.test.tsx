import {
  answerSheet,
  handout,
  outline,
  pauseNumbers,
  presetRules,
  shownSlides,
} from '@registro/lesson-deck';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { demoDeck } from '../../demo';
import { gobboPanels } from '../../regia/gobbo';
import { AnswerSheet, HandoutSheet, OutlineSheet, slideList } from './sheets';
import { printQuery, readView } from './stampa';

const deck = demoDeck();
const rules = presetRules(deck.preset);

/** Every private text of the invented lesson, and its textbook pages. */
function privateTexts(): string[] {
  const out: string[] = [];
  if (deck.pages) out.push(deck.pages);
  for (const s of deck.slides) {
    const p = s.notes.private;
    out.push(s.notes.pages, p.direction, p.spoken, ...p.dates, ...p.further, ...p.links);
    for (const q of p.questions) out.push(q.q, q.a);
  }
  // Only texts long enough to be told apart from the study text.
  return out.map((t) => t.trim()).filter((t) => t.length > 12);
}

describe('the handout drawn', () => {
  it('never prints the direction, the spoken text or the pages', () => {
    const html = renderToStaticMarkup(<HandoutSheet handout={handout(deck, null, rules)} />);
    const texts = privateTexts();
    expect(texts.length).toBeGreaterThan(3);
    for (const t of texts) expect(html).not.toContain(t.slice(0, 40));
    expect(html).not.toContain('Slide nascosta');
  });

  it('prints the chosen slides with their study text and the credits at the end', () => {
    const html = renderToStaticMarkup(<HandoutSheet handout={handout(deck, [1], rules)} />);
    const second = shownSlides(deck)[1];
    expect(second).toBeDefined();
    expect(html).toContain(`>${second?.title}</h3>`);
    expect(html).not.toContain(`>${shownSlides(deck)[0]?.title}</h3>`);
    expect(html.indexOf('Crediti delle immagini')).toBeGreaterThan(html.indexOf('</h3>'));
    // The whole card, also the fields the wall does not show.
    expect(html).toContain('<dt>Descrizione</dt>');
    // Light Markdown: bold becomes <strong>, never HTML from the text.
    expect(html).toContain('<strong>');
  });

  it('says when nothing is chosen', () => {
    const html = renderToStaticMarkup(<HandoutSheet handout={handout(deck, [])} />);
    expect(html).toContain('Nessuna slide scelta');
  });

  it('names the slides of a credit in words', () => {
    expect(slideList([0])).toBe('slide 1');
    expect(slideList([0, 2, 3])).toBe('slide 1, 3 e 4');
  });
});

describe('the outline drawn', () => {
  it('has a row per shown slide and the total', () => {
    const o = outline(deck, rules);
    const html = renderToStaticMarkup(<OutlineSheet title={deck.title} outline={o} />);
    expect(html.match(/<tr>/g)?.length).toBe(shownSlides(deck).length + 2);
    expect(html).toContain(`${o.totalMinutes} minuti`);
  });
});

describe('the answer sheet drawn', () => {
  it('numbers the pauses as the gobbo of the Regia, without the question', () => {
    const shown = shownSlides(deck);
    const numbers = pauseNumbers(shown);
    const titles = shown.flatMap((s, i) =>
      gobboPanels(s, { rules, view: 'study', pauseNumber: numbers[i] ?? 0 })
        .filter((p) => p.id === 'pause')
        .map((p) => p.title.split(' · ')[0]),
    );
    const html = renderToStaticMarkup(<AnswerSheet title={deck.title} rows={answerSheet(deck)} />);
    const sheet = [...html.matchAll(/<span class="answers-number">(.*?)<\/span>/g)].map(
      (m) => m[1],
    );
    expect(sheet).toEqual(titles);
    expect(sheet.length).toBeGreaterThan(0);
    for (const s of shown) if (s.pause) expect(html).not.toContain(s.pause.question);
    expect(html).toContain('answers-letter');
  });
});

describe('the address of «Stampa»', () => {
  it('reads the sheet and keeps the lesson and the slides', () => {
    expect(readView(null)).toBe('dispensa');
    expect(readView('foglio')).toBe('foglio');
    expect(readView('altro')).toBe('dispensa');
    expect(printQuery('dispensa', true, [0, 3])).toBe('?v=dispensa&d=scrivi&s=0&s=3');
    expect(printQuery('foglio', false, [0, 3])).toBe('?v=foglio&s=0&s=3');
    expect(printQuery('scaletta', false, null)).toBe('?v=scaletta');
  });
});
