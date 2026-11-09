import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FamilyFormPage } from './family-forms';
import { PrintSheet } from './print-sheet';

const render = (form: Parameters<typeof FamilyFormPage>[0]['form']) =>
  renderToStaticMarkup(
    <PrintSheet>
      <FamilyFormPage
        form={form}
        school="Istituto Galilei"
        student="Giulia Verdi"
        className="4ª B"
      />
    </PrintSheet>,
  );

describe('FamilyFormPage', () => {
  it('prints the delegation with the space for the copy of the document', () => {
    const html = render('pickup_delegation');
    expect(html).toContain('lang="it"');
    expect(html).toContain('Delega al ritiro dello studente minorenne');
    expect(html).toContain('Studente: Giulia Verdi · Classe 4ª B');
    expect(html).toContain('Documento di riconoscimento (tipo e numero)');
    expect(html).toContain('Spazio per la copia del documento di riconoscimento');
    expect(html).toContain('Firma:');
    // A form to fill in, not a list of signatures.
    expect(html).not.toContain('<th scope="col">Firma</th>');
  });

  it('prints the two requests without the space for a document', () => {
    for (const form of ['standing_permission', 'early_exit'] as const) {
      const html = render(form);
      expect(html).not.toContain('copia del documento');
      expect(html).toContain('Riservato alla scuola');
    }
    expect(render('standing_permission')).toContain('Giorni della settimana');
    expect(render('early_exit')).toContain('Ora dell’uscita');
  });
});
