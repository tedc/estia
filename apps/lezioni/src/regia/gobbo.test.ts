import { emptySlide, presetRules, type Slide } from '@registro/lesson-deck';
import { describe, expect, it } from 'vitest';
import { demoDeck } from '../demo';
import { cardReading, GOBBO_ORDER, gobboPanels, pauseNumbers, safeHref } from './gobbo';

const rules = presetRules('storia-arte');
const panels = (slide: Slide, view: 'study' | 'spoken' = 'study') =>
  gobboPanels(slide, { rules, view, pauseNumber: 1 });

/** A slide with every field the gobbo reads. */
function fullSlide(): Slide {
  const s = emptySlide('piena');
  return {
    ...s,
    move: 'observe',
    today: 'Le stazioni copiano la capanna.',
    otherSubjects: 'Storia: le pievi.',
    card: {
      template: 'opera',
      fields: {
        title: 'Pieve',
        author: 'Maestranze',
        description: 'Una facciata a capanna.',
        analysis: 'Conci di pietra.',
        meaning: 'La casa di tutti.',
        reception: 'Piace ai turisti.',
      },
    },
    resources: [{ title: 'Il modello 3D', url: 'https://example.org/pieve' }],
    pause: {
      kind: 'closed',
      question: 'Che cosa sta sopra il portale?',
      options: ['Il rosone', 'Il campanile', 'La cupola'],
      correct: 0,
      answer: 'Il rosone.',
      competence: 'LETTURA_OPERA',
    },
    notes: {
      study: 'Il **testo** di studio.',
      pages: 'pagine 99-104',
      private: {
        direction: 'Indica il portale.',
        spoken: 'Detto a voce: guardate qui.',
        questions: [{ q: 'Chi l’ha costruita?', a: 'Maestranze del posto.' }],
        dates: ['1100 circa'],
        further: ['Le pievi di campagna'],
        links: ['Il romanico in città'],
      },
    },
  };
}

describe('the gobbo of the Regia', () => {
  it('has every panel in the order of arthistory, with their names', () => {
    const list = panels(fullSlide());
    expect(list.map((p) => p.id)).toEqual([...GOBBO_ORDER]);
    expect(list.map((p) => p.title)).toEqual([
      'Osservazione guidata',
      'Testo o parlato',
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
      'Pausa 1 · a scelta · lettura opera',
      'Se te lo chiedono',
    ]);
  });

  it('shows a panel only when the slide has its field, keeping the order', () => {
    expect(panels(emptySlide('vuota'))).toEqual([]);
    const full = fullSlide();
    for (const drop of GOBBO_ORDER) {
      const s = structuredClone(full);
      if (drop === 'move') s.move = null;
      if (drop === 'view') s.notes.private.spoken = '';
      if (drop === 'study') {
        s.notes.study = '';
        s.notes.private.spoken = '';
      }
      if (drop === 'direction') s.notes.private.direction = ' ';
      if (drop === 'today') s.today = '';
      if (drop === 'pages') s.notes.pages = '';
      if (drop === 'otherSubjects') s.otherSubjects = '';
      if (drop === 'card') s.card = null;
      if (drop === 'dates') s.notes.private.dates = [''];
      if (drop === 'further') s.notes.private.further = [];
      if (drop === 'resources') s.resources = [];
      if (drop === 'links') s.notes.private.links = [];
      if (drop === 'pause') s.pause = null;
      if (drop === 'questions') s.notes.private.questions = [];
      const ids = panels(s).map((p) => p.id);
      expect(ids).not.toContain(drop);
      const expected = GOBBO_ORDER.filter(
        (id) => id !== drop && !(drop === 'study' && id === 'view'),
      );
      expect(ids).toEqual(expected);
    }
  });

  it('Testo/Parlato swaps the text, and the spoken one alone is shown as it is', () => {
    const s = fullSlide();
    const study = panels(s, 'study').find((p) => p.id === 'study');
    const spoken = panels(s, 'spoken').find((p) => p.id === 'study');
    expect(study).toMatchObject({ title: 'Testo di studio', markdown: 'Il **testo** di studio.' });
    expect(spoken).toMatchObject({ title: 'Parlato', markdown: 'Detto a voce: guardate qui.' });
    s.notes.study = '';
    const only = panels(s, 'study');
    expect(only.map((p) => p.id)).not.toContain('view');
    expect(only.find((p) => p.id === 'study')).toMatchObject({ title: 'Parlato' });
  });

  it('reads the card by level, then the other fields the wall does not show', () => {
    expect(cardReading(fullSlide(), rules.cardTemplates)).toEqual([
      { label: 'Che cosa si vede', text: 'Una facciata a capanna.' },
      { label: 'Come è fatta', text: 'Conci di pietra.' },
      { label: 'Che cosa vuol dire', text: 'La casa di tutti.' },
      { label: 'Accoglienza', text: 'Piace ai turisti.' },
    ]);
    // A template the rules do not know: every field by its key.
    expect(
      cardReading(
        { card: { template: 'ignota', fields: { a: 'uno', b: ' ' } } },
        rules.cardTemplates,
      ),
    ).toEqual([{ label: 'a', text: 'uno' }]);
  });

  it('numbers the pauses as the sheet does', () => {
    const deck = demoDeck();
    expect(pauseNumbers(deck.slides)).toEqual([0, 0, 1, 0, 0]);
  });

  it('opens only web addresses', () => {
    expect(safeHref('https://example.org/a b')).toBe('https://example.org/a%20b');
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('file:///etc/passwd')).toBeNull();
    expect(safeHref('non è un indirizzo')).toBeNull();
  });
});
