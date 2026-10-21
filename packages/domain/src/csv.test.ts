import { describe, expect, it } from 'vitest';
import { csvRecords, parseCsv, toCsv } from './csv';

describe('parseCsv', () => {
  it('reads quotes, doubled quotes, line breaks, both separators and a BOM', () => {
    expect(parseCsv('﻿a;b\r\n"x;y";"di ""Rossi"""\n"riga\nnuova";2\n\n')).toEqual([
      ['a', 'b'],
      ['x;y', 'di "Rossi"'],
      ['riga\nnuova', '2'],
    ]);
    expect(parseCsv('a,b\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
  it('gives records by lowercased header', () => {
    expect(csvRecords('Cognome;Nome\nVerdi; Giulia ').records).toEqual([
      { cognome: 'Verdi', nome: 'Giulia' },
    ]);
  });
});

describe('toCsv', () => {
  it('defuses formulas behind a tab or a carriage return, and leaves negative numbers alone', () => {
    expect(toCsv([['\t=1+1', '\r@SUM(A1)', -3]])).toBe('﻿"\'\t=1+1";"\'\r@SUM(A1)";-3\r\n');
  });

  it('quotes where needed and defuses formulas', () => {
    expect(
      toCsv([
        ['a;b', 'x', null],
        ['=SOMMA(A1)', 3, 'ok'],
      ]),
    ).toBe('﻿"a;b";x;\r\n"\'=SOMMA(A1)";3;ok\r\n');
  });
});
