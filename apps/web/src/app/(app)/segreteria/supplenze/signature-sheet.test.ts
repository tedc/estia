import { describe, expect, it } from 'vitest';
import { sheetText, signatureSheets, signatureText } from './signature-sheet';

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

  it('says anticipations, late entries and early exits, and lists the classes for the desk', () => {
    const sheets = signatureSheets(
      [
        {
          absent: 'Ferri',
          className: '4ª B',
          slot: 3,
          substitute: 'Rossi',
          campus: null,
          kind: 'anticipation',
        },
        {
          absent: 'Ferri',
          className: '4ª B',
          slot: 1,
          substitute: '',
          campus: null,
          kind: 'late_entry',
        },
      ],
      [
        { className: '4ª B', campus: null, kind: 'early_exit', atSlot: 3 },
        { className: '4ª B', campus: null, kind: 'late_entry', atSlot: 2 },
        { className: '1ª A', campus: 'Annesso', kind: 'early_exit', atSlot: 5 },
      ],
    );
    expect(sheets.map((s) => s.campus)).toEqual(['Annesso', null]);
    expect(sheetText('giovedì 5 novembre', sheets)).toBe(
      [
        'Supplenze · giovedì 5 novembre · Plesso Annesso',
        'Entrate e uscite delle classi:',
        '- 1ª A esce dopo la 5ª ora',
        '',
        'Supplenze · giovedì 5 novembre',
        'Ferri · 4ª B · 1ª ora → entrata posticipata',
        'Ferri · 4ª B · 3ª ora → Rossi (anticipo)',
        'Entrate e uscite delle classi:',
        '- 4ª B entra alla 2ª ora',
        '- 4ª B esce dopo la 3ª ora',
      ].join('\n'),
    );
  });
});

describe('signatureText', () => {
  const row = { absent: 'Ferri', className: '4ª B', slot: 2, substitute: 'Rossi', campus: null };
  it('leaves the box empty while the paper wants the signature, else says where it was done', () => {
    expect(signatureText(row)).toBe('');
    expect(
      signatureText({ ...row, progress: { seen: 'register', signed: null, signOnSheet: true } }),
    ).toBe('');
    expect(
      signatureText({
        ...row,
        progress: { seen: 'register', signed: 'register', signOnSheet: false },
      }),
    ).toBe('firmata nel registro');
    expect(
      signatureText({ ...row, progress: { seen: 'paper', signed: 'paper', signOnSheet: false } }),
    ).toBe('firmata sul foglio');
    // Register only: notice taken, the hour still to sign in the register.
    expect(
      signatureText({ ...row, progress: { seen: 'register', signed: null, signOnSheet: false } }),
    ).toBe('vista nel registro');
  });

  it('marks in the copied text the hours already signed in the register', () => {
    const sheets = signatureSheets([
      { ...row, progress: { seen: 'register', signed: 'register', signOnSheet: false } },
    ]);
    expect(sheetText('giovedì 5 novembre', sheets)).toBe(
      [
        'Supplenze · giovedì 5 novembre',
        'Ferri · 4ª B · 2ª ora → Rossi (firmata nel registro)',
      ].join('\n'),
    );
  });
});
