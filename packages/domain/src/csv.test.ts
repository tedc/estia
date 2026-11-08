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
  it('reads cells pasted from a spreadsheet, separated by tabs', () => {
    expect(parseCsv('cognome\tnome\tclasse\nVerdi\tGiulia, detta Giuly\t4B')).toEqual([
      ['cognome', 'nome', 'classe'],
      ['Verdi', 'Giulia, detta Giuly', '4B'],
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

  it('writes with the separator asked for, quoting it inside a cell', () => {
    expect(toCsv([['a,b', 'c;d', 1]], ',')).toBe('﻿"a,b",c;d,1\r\n');
    expect(toCsv([['a', 'b c']], '\t')).toBe('﻿a\tb c\r\n');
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
