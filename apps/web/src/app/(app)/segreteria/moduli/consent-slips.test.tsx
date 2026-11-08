import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConsentSlips, slipSignatureLines } from './consent-slips';

const printedAt = '2026-11-08T09:05:00.000Z';
const form = {
  title: 'Autorizzazione: Museo Egizio',
  body: 'Autorizzo la partecipazione.\nRitrovo alle 8.',
  deadline: '2026-11-20',
  allGuardians: false,
};
const students = [
  { requestId: 'cnr_a', givenName: 'Giulia', familyName: 'Verdi', className: '4ª B' },
  { requestId: 'cnr_b', givenName: 'Luca', familyName: 'Bruni', className: null },
];

describe('ConsentSlips', () => {
  it('prints a page per student with the form, the slip and the signature', () => {
    const html = renderToStaticMarkup(
      <ConsentSlips
        school="Istituto Galilei"
        form={form}
        students={students}
        printedAt={printedAt}
      />,
    );
    expect(html).toContain('lang="it"');
    expect(html.match(/class="print-page"/g)).toHaveLength(2);
    expect(html).toContain('Istituto Galilei');
    expect(html).toContain('Da restituire entro il 20/11/2026');
    expect(html).toContain('Ritrovo alle 8.');
    expect(html).toContain('Verdi Giulia');
    expect(html).toContain('4ª B');
    expect(html).toContain('☐ accetto');
    expect(html).toContain('☐ non accetto');
    expect(html).toContain('Tagliando da ritagliare');
    // The date and one signature, on each of the two pages.
    expect(html.match(/class="print-sign"/g)).toHaveLength(4);
  });

  it('asks the signatures of both parents when the form needs them', () => {
    expect(slipSignatureLines(false)).toHaveLength(1);
    expect(slipSignatureLines(true)).toHaveLength(2);
    const html = renderToStaticMarkup(
      <ConsentSlips
        school={null}
        form={{ ...form, allGuardians: true }}
        students={students.slice(0, 1)}
        printedAt={printedAt}
      />,
    );
    expect(html).toContain('Firma del secondo genitore');
  });
});
