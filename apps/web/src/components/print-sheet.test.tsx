import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  PrintPage,
  PrintSheet,
  printedText,
  signedInRegisterText,
  watchPrintTime,
} from './print-sheet';

const printedAt = '2026-11-08T09:05:00.000Z';

describe('PrintSheet', () => {
  it('prints the school, the title, the date, the rows and the footer, in Italian', () => {
    const html = renderToStaticMarkup(
      <PrintSheet>
        <PrintPage
          school="Istituto Galilei"
          title="Circolare n. 12"
          date="2026-11-08"
          subtitle="Plesso Centrale"
          columns={['Destinatario', 'Classe']}
          rows={[
            { key: 'a', cells: ['Rossi Maria', '4ª B'], signed: null },
            {
              key: 'b',
              cells: ['Bianchi Luca', '4ª B'],
              signed: signedInRegisterText('2026-11-07T15:30:00.000Z'),
            },
          ]}
          printedAt={printedAt}
        />
      </PrintSheet>,
    );
    expect(html).toContain('lang="it"');
    expect(html).toContain('Istituto Galilei');
    expect(html).toContain('<h2>Circolare n. 12</h2>');
    expect(html).toContain('08/11/2026 · Plesso Centrale');
    expect(html).toContain('<th scope="col">Firma</th>');
    expect(html).toContain('<td class="signature"></td>');
    expect(html).toContain('firmato nel registro il 07/11/2026');
    expect(html).toContain('Stampato il 08/11/2026 alle 10:05');
  });

  it('without signatures it is a plain list; without rows it says so', () => {
    const list = renderToStaticMarkup(
      <PrintPage
        title="Supplenze"
        columns={['Assente']}
        rows={[{ key: 'a', cells: ['Ferri'] }]}
        signature={false}
        printedAt={printedAt}
      />,
    );
    expect(list).not.toContain('Firma');
    expect(list).not.toContain('signature');
    const none = renderToStaticMarkup(
      <PrintPage
        title="Supplenze"
        columns={['Assente']}
        rows={[]}
        empty="Nessuna supplenza oggi."
        printedAt={printedAt}
      />,
    );
    expect(none).toContain('Nessuna supplenza oggi.');
    expect(none).not.toContain('<table');
  });

  it('says dates in Italy, also across midnight', () => {
    expect(signedInRegisterText('2026-11-07T23:30:00.000Z')).toBe(
      'firmato nel registro il 08/11/2026',
    );
    expect(printedText('2026-11-07T23:30:00.000Z')).toBe('Stampato il 08/11/2026 alle 00:30');
  });

  it('takes the time in the footer when printing starts, not when the page was loaded', () => {
    const page = (at?: string) =>
      renderToStaticMarkup(
        <PrintSheet printedAt={at}>
          <PrintPage title="Supplenze" columns={['Assente']} rows={[]} />
        </PrintSheet>,
      );
    // Rendered on the server, before the sheet is on screen: no time yet, so no hydration mismatch.
    expect(page()).not.toContain('Stampato');
    const window = new EventTarget();
    let at = printedAt;
    const times = ['2026-11-08T13:40:00.000Z', '2026-11-08T14:15:00.000Z'];
    const stop = watchPrintTime(
      window,
      (t) => {
        at = t;
      },
      () => times.shift() ?? '',
    );
    expect(page(at)).toContain('Stampato il 08/11/2026 alle 10:05');
    window.dispatchEvent(new Event('beforeprint'));
    expect(page(at)).toContain('Stampato il 08/11/2026 alle 14:40');
    window.dispatchEvent(new Event('beforeprint'));
    expect(page(at)).toContain('alle 15:15');
    stop();
    window.dispatchEvent(new Event('beforeprint'));
    expect(at).toBe('2026-11-08T14:15:00.000Z');
  });
});
