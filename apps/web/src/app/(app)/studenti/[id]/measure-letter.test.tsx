import type { DisciplinaryMeasure } from '@registro/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { appealWhereText, MeasureLetter } from './measure-letter';

const measure: DisciplinaryMeasure = {
  id: 'dsc_00000000000000000000',
  studentId: 'stu_00000000000000000000',
  body: 'class_council',
  kind: 'suspension',
  decidedOn: '2026-11-02',
  startsOn: '2026-11-04',
  endsOn: '2026-11-06',
  days: 3,
  description: 'Comportamento offensivo verso un compagno, reiterato.',
  noteIds: [],
  recordedBy: 'usr_00000000000000000000',
  cancellation: null,
};

describe('MeasureLetter', () => {
  it('prints the measure, where to appeal and the receipt to sign, in Italian', () => {
    const html = renderToStaticMarkup(
      <MeasureLetter
        school="Istituto Galilei"
        measure={measure}
        appeal="both"
        studentName="Giulia Verdi"
        className="4ª B"
        seenAt={null}
        printedAt="2026-11-08T09:05:00.000Z"
      />,
    );
    expect(html).toContain('lang="it"');
    expect(html).toContain('Comunicazione di provvedimento disciplinare');
    expect(html).toContain('02/11/2026 · Giulia Verdi, 4ª B');
    expect(html).toContain('di 3 giorni');
    expect(html).toContain('dal 04/11/2026 al 06/11/2026');
    expect(html).toContain('Ricevuta di consegna');
    expect(html).toContain('genitore o tutore di Giulia Verdi');
    expect(html).not.toContain('Presa visione nel registro');
    // The receipt is the signature: no «Firma» column in the table.
    expect(html).not.toContain('<th scope="col">Firma</th>');
  });

  it('writes a notice already taken in the register on the receipt', () => {
    const html = renderToStaticMarkup(
      <MeasureLetter
        school={null}
        measure={measure}
        appeal="paper"
        studentName="Giulia Verdi"
        className={null}
        seenAt="2026-11-03T16:20:00.000Z"
      />,
    );
    expect(html).toContain('Presa visione nel registro il 03/11/2026');
    expect(html).toContain('in segreteria, su carta o via PEC');
  });

  it('tells where to appeal as the school takes appeals', () => {
    expect(appealWhereText('register')).toBe('nel registro elettronico');
    expect(appealWhereText('both')).toMatch(/registro.*PEC/);
  });
});
