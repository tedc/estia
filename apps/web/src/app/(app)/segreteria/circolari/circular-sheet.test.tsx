import type { CircularSheet } from '@registro/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CircularSheetPages } from './circular-sheet';

const sheet: CircularSheet = {
  id: 'com_00000000000000000001',
  number: 12,
  title: 'Sciopero del 30 novembre',
  body: 'Il personale dichiari se aderisce.',
  publishedAt: '2026-11-08T09:00:00.000Z',
  ackDueOn: '2026-11-12',
  adhesion: { kind: 'strike', dueOn: '2026-11-12' },
  signature: true,
  choices: ['join', 'not_join', 'undecided'],
  rows: [
    {
      userId: 'usr_a',
      displayName: 'Prof. Bianchi',
      readAt: null,
      paperAt: null,
      answeredInRegister: false,
    },
    {
      userId: 'usr_b',
      displayName: 'Prof. Rossi',
      readAt: '2026-11-08T10:00:00.000Z',
      paperAt: null,
      answeredInRegister: true,
    },
    {
      userId: 'usr_c',
      displayName: 'Prof. Verdi',
      readAt: null,
      paperAt: '2026-11-09T10:00:00.000Z',
      answeredInRegister: false,
    },
  ],
};

const printedAt = '2026-11-08T09:05:00.000Z';

describe('the sheet of a circular (HYB-3)', () => {
  it('has the text, the strike columns and the signature, marking who read in the register', () => {
    const html = renderToStaticMarkup(
      <CircularSheetPages sheet={sheet} school="Istituto Galilei" printedAt={printedAt} />,
    );
    expect(html).toContain('<h2>Circolare n. 12: Sciopero del 30 novembre</h2>');
    expect(html).toContain('Il personale dichiari se aderisce.');
    expect(html).toContain('<th scope="col">Aderisco</th>');
    expect(html).toContain('<th scope="col">Non ho ancora deciso</th>');
    expect(html).toContain('<th scope="col">Firma per presa visione</th>');
    expect(html).toContain('firmato nel registro il 08/11/2026');
    expect(html).toContain('firmato sul foglio il 09/11/2026');
    // Who declared in the register: said, never what.
    expect(html).toContain('dichiarata nel registro');
  });

  it('with the register only, it is a plain list of the recipients', () => {
    const html = renderToStaticMarkup(
      <CircularSheetPages
        sheet={{ ...sheet, signature: false, choices: [] }}
        school="Istituto Galilei"
        printedAt={printedAt}
      />,
    );
    expect(html).not.toContain('Firma per presa visione');
    expect(html).not.toContain('Aderisco');
    expect(html).toContain('Prof. Bianchi');
  });
});
