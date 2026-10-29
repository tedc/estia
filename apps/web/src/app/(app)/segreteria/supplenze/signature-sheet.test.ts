import { describe, expect, it } from 'vitest';
import { sheetText, signatureSheets } from './signature-sheet';

describe('signatureSheets', () => {
  it('makes one sheet per plesso, rows by absent and hour, the hours not given left empty', () => {
    const sheets = signatureSheets([
      { absent: 'Galli', className: '4ª B', slot: 4, substitute: '', campus: 'Centrale' },
      { absent: 'Ferri', className: '4ª B', slot: 3, substitute: 'Rossi', campus: 'Centrale' },
      { absent: 'Ferri', className: '4ª B', slot: 2, substitute: 'Rossi', campus: 'Centrale' },
      { absent: 'Neri', className: '1ª A', slot: 1, substitute: 'Bianchi', campus: null },
      { absent: 'Conti', className: '2ª C', slot: 5, substitute: '', campus: 'Annesso' },
    ]);
    expect(sheets.map((s) => [s.campus, s.rows.map((r) => `${r.absent}${r.slot}`)])).toEqual([
      ['Annesso', ['Conti5']],
      ['Centrale', ['Ferri2', 'Ferri3', 'Galli4']],
      [null, ['Neri1']],
    ]);
    expect(sheetText('giovedì 5 novembre', sheets.slice(0, 2))).toBe(
      [
        'Supplenze · giovedì 5 novembre · Plesso Annesso',
        'Conti · 2ª C · 5ª ora → da assegnare',
        '',
        'Supplenze · giovedì 5 novembre · Plesso Centrale',
        'Ferri · 4ª B · 2ª ora → Rossi',
        'Ferri · 4ª B · 3ª ora → Rossi',
        'Galli · 4ª B · 4ª ora → da assegnare',
      ].join('\n'),
    );
  });
});
