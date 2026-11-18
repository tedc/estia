import { describe, expect, it } from 'vitest';
import {
  type ConnectionColumnMapping,
  type ConnectionRosterEntry,
  type ParsedConnectionRow,
  parseConnectionReport,
  reconcileConnectionReport,
} from './meeting-connections';

const mapping: ConnectionColumnMapping = {
  headerRow: 1,
  emailColumn: 0,
  nameColumn: 1,
  joinedColumn: 2,
  leftColumn: 3,
  durationColumn: 4,
  durationUnit: 'seconds',
};
const header = 'Email;Nome;Ingresso;Uscita;Durata';
const identityMapping: ConnectionColumnMapping = {
  ...mapping,
  joinedColumn: null,
  leftColumn: null,
  durationColumn: null,
};

function parseRecord(record: string, overrides: Partial<ConnectionColumnMapping> = {}) {
  return parseConnectionReport(`${header}\n${record}`, { ...mapping, ...overrides });
}

describe('parseConnectionReport', () => {
  it('normalizes emails and explicit time zones, preserving a reported aggregate duration', () => {
    expect(
      parseRecord(
        '  MARIA.ROSSI+seduta@EXAMPLE.TEST ; Maria Rossi ;2026-11-09T14:00:00+01:00;2026-11-09T15:00:00+01:00;1200',
      ),
    ).toEqual({
      columns: ['Email', 'Nome', 'Ingresso', 'Uscita', 'Durata'],
      errors: [],
      rows: [
        {
          row: 2,
          email: 'maria.rossi+seduta@example.test',
          displayName: 'Maria Rossi',
          firstJoinedAt: '2026-11-09T13:00:00.000Z',
          lastLeftAt: '2026-11-09T14:00:00.000Z',
          durationSeconds: 1200,
        },
      ],
    });
  });

  it.each([',', ';', '\t'])(
    'reads %j separators, BOM, escaped quotes and multiline cells',
    (sep) => {
      const csv = [
        ['Email', 'Nome', 'Ingresso', 'Uscita', 'Durata'].join(sep),
        ['maria@example.test', '"Maria; Rossi, detta ""M""\nDocente"', '', '', '0'].join(sep),
      ].join('\r\n');
      const result = parseConnectionReport(`\uFEFF${csv}\r\n`, mapping);
      expect(result.errors).toEqual([]);
      expect(result.rows[0]).toMatchObject({
        row: 2,
        displayName: 'Maria; Rossi, detta "M"\nDocente',
        durationSeconds: 0,
      });
    },
  );

  it('detects the separator from the selected logical header, ignoring delimiters in quoted cells', () => {
    const csv = [
      '"Riepilogo; seduta, numero 1\nsu due righe"',
      '',
      '"Email; contatto, account"\t"Nome\ndel convocato"\tDurata',
      'maria@example.test\tMaria\t4.1',
    ].join('\n');
    const result = parseConnectionReport(csv, {
      ...identityMapping,
      headerRow: 3,
      durationColumn: 2,
      durationUnit: 'minutes',
    });
    expect(result).toEqual({
      columns: ['Email; contatto, account', 'Nome\ndel convocato', 'Durata'],
      errors: [],
      rows: [
        {
          row: 4,
          email: 'maria@example.test',
          displayName: 'Maria',
          firstJoinedAt: null,
          lastLeftAt: null,
          durationSeconds: 246,
        },
      ],
    });
  });

  it('maps positions rather than header names, including duplicate header labels', () => {
    const result = parseConnectionReport('Dato;Dato\nMaria;maria@example.test', {
      ...identityMapping,
      emailColumn: 1,
      nameColumn: 0,
    });
    expect(result.errors).toEqual([]);
    expect(result.rows[0]).toMatchObject({ email: 'maria@example.test', displayName: 'Maria' });
  });

  it('returns columns and a clear error when neither identity column is selected', () => {
    const result = parseRecord('maria@example.test;Maria;;;', {
      emailColumn: null,
      nameColumn: null,
    });
    expect(result.columns).toEqual(header.split(';'));
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      { row: 1, message: 'Seleziona almeno la colonna dell’email o del nome prima di importare.' },
    ]);
  });

  it.each([
    { emailColumn: 1 },
    { nameColumn: 5 },
    { nameColumn: -1 },
    { nameColumn: 0.5 },
    { joinedColumn: 100 },
    { durationColumn: 2 },
  ])('rejects duplicate or out-of-header mappings: %j', (overrides) => {
    const result = parseRecord('maria@example.test;Maria;;;', overrides);
    expect(result.rows).toEqual([]);
    expect(result.errors).not.toEqual([]);
    expect(result.columns).toEqual(header.split(';'));
  });

  it.each([0, -1, 1.5, 101, Number.NaN])('rejects invalid headerRow %s', (headerRow) => {
    const result = parseConnectionReport(header, { ...mapping, headerRow });
    expect(result.rows).toEqual([]);
    expect(result.errors).not.toEqual([]);
  });

  it.each(['', '\n', '\uFEFF', ';;;;'])('rejects an empty header: %j', (csv) => {
    const result = parseConnectionReport(csv, mapping);
    expect(result.rows).toEqual([]);
    expect(result.errors).not.toEqual([]);
  });

  it('rejects a missing selected header', () => {
    expect(parseConnectionReport(header, { ...mapping, headerRow: 2 }).errors).toEqual([
      { row: 2, message: 'La riga di intestazione selezionata è vuota o non esiste.' },
    ]);
  });

  it('allows empty email with a name, and empty name with an email', () => {
    const result = parseConnectionReport(`${header}\n;Maria;;;\nmaria@example.test;;;;`, mapping);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        row: 2,
        email: null,
        displayName: 'Maria',
        firstJoinedAt: null,
        lastLeftAt: null,
        durationSeconds: null,
      },
      {
        row: 3,
        email: 'maria@example.test',
        displayName: null,
        firstJoinedAt: null,
        lastLeftAt: null,
        durationSeconds: null,
      },
    ]);
  });

  it('ignores unmapped values, but does not infer identity or duration', () => {
    const result = parseRecord(
      'maria@example.test;Maria;2026-11-09T13:00:00Z;2026-11-09T14:00:00Z;unrecognized',
      { durationColumn: null },
    );
    expect(result.errors).toEqual([]);
    expect(result.rows[0]?.durationSeconds).toBeNull();
    const unmapped = parseRecord('not an email;Maria;local time;invalid;anything', {
      ...identityMapping,
      emailColumn: null,
    });
    expect(unmapped.errors).toEqual([]);
    expect(unmapped.rows[0]).toMatchObject({ email: null, firstJoinedAt: null, lastLeftAt: null });
  });

  it('ignores blank records and rejects nonblank data without identity', () => {
    const result = parseConnectionReport(
      `${header}\n\n  \n;;;;\n"";"";;;\n;;;;10\n;Maria;;;`,
      mapping,
    );
    expect(result.errors).toEqual([{ row: 6, message: 'La riga non contiene né email né nome.' }]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]?.row).toBe(7);
  });

  it.each([
    'no-email',
    'maria@@example.test',
    'maria @example.test',
    'maria@example',
    'maria@example..test',
    '.maria@example.test',
    'maria.@example.test',
    'ma..ria@example.test',
    'Maria <maria@example.test>',
    `${'a'.repeat(242)}@example.test`,
  ])('rejects invalid or overlong emails: %s', (email) => {
    const result = parseRecord(`${email};Maria;;;`);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toContain('email');
  });

  it('accepts the name and email length limits, rejecting only overlong names', () => {
    const email = `${'a'.repeat(241)}@example.test`;
    expect(email).toHaveLength(254);
    const accepted = parseRecord(`${email};${'N'.repeat(200)};;;`);
    expect(accepted.errors).toEqual([]);
    expect(accepted.rows).toHaveLength(1);
    const rejected = parseRecord(`;${'N'.repeat(201)};;;`);
    expect(rejected.rows).toEqual([]);
    expect(rejected.errors[0]?.message).toContain('200');
  });

  it.each([
    '2026-11-09',
    '2026-11-09T14:00:00',
    '09/11/2026 14:00',
    '2026-02-29T14:00:00Z',
    '2024-02-30T14:00:00Z',
    '1900-02-29T14:00:00Z',
    '2026-04-31T14:00:00Z',
    '2026-00-01T14:00:00Z',
    '2026-13-01T14:00:00Z',
    '2026-11-00T14:00:00Z',
    '2026-11-09T24:00:00Z',
    '2026-11-09T14:60:00Z',
    '2026-11-09T14:00:60Z',
    '2026-11-09T14:00:00+24:00',
    '2026-11-09T14:00:00+01:60',
  ])('rejects impossible or non-ISO times with explicit offsets: %s', (time) => {
    for (const record of [`;Maria;${time};;`, `;Maria;;${time};`]) {
      const result = parseRecord(record);
      expect(result.rows).toEqual([]);
      expect(result.errors[0]?.message).toContain('ISO 8601');
    }
  });

  it.each([
    ['2024-02-29T14:00:00Z', '2024-02-29T14:00:00.000Z'],
    ['2000-02-29T14:00:00Z', '2000-02-29T14:00:00.000Z'],
    ['2026-11-09T14:00-0130', '2026-11-09T15:30:00.000Z'],
    ['2026-11-09T00:00:00+01:00', '2026-11-08T23:00:00.000Z'],
    ['2026-11-09T14:00:00.123456Z', '2026-11-09T14:00:00.123456Z'],
    ['9999-12-31T23:59:59-01:00', '+010000-01-01T00:59:59.000Z'],
    ['0000-01-01T00:00:00+01:00', '-000001-12-31T23:00:00.000Z'],
  ])('accepts real ISO times: %s', (time, expected) => {
    const result = parseRecord(`;Maria;${time};;`);
    expect(result.errors).toEqual([]);
    expect(result.rows[0]?.firstJoinedAt).toBe(expected);
  });

  it.each([
    '2026-11-09T13:00:59.9999999Z',
    '2026-11-09T14:00:59.9999999+01:00',
    '2026-11-09T13:00:00.1234560Z',
    '2026-11-09T13:00:00.12345678Z',
  ])('rejects excess timestamp precision explicitly without rounding: %s', (time) => {
    const joined = parseRecord(`;Maria;${time};;`);
    expect(joined.rows).toEqual([]);
    expect(joined.errors).toEqual([
      {
        row: 2,
        message: 'La precisione dell’ingresso non può superare 6 cifre decimali nei secondi.',
      },
    ]);
    const left = parseRecord(`;Maria;;${time};`);
    expect(left.rows).toEqual([]);
    expect(left.errors).toEqual([
      {
        row: 2,
        message: 'La precisione dell’uscita non può superare 6 cifre decimali nei secondi.',
      },
    ]);
  });

  it.each(['Z', '+01:00'])(
    'preserves six fractional digits without carrying seconds: %s',
    (offset) => {
      const time = `2026-11-09T14:00:59.999999${offset}`;
      const expected = `2026-11-09T${offset === 'Z' ? '14' : '13'}:00:59.999999Z`;
      const result = parseRecord(`;Maria;${time};${time};`);
      expect(result.errors).toEqual([]);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0]).toMatchObject({ firstJoinedAt: expected, lastLeftAt: expected });
    },
  );

  it('compares instants across offsets and allows exit equal to entry', () => {
    const equal = parseRecord(';Maria;2026-11-09T14:00:00+01:00;2026-11-09T13:00:00Z;');
    expect(equal.errors).toEqual([]);
    const reversed = parseRecord(';Maria;2026-11-09T14:00:00+01:00;2026-11-09T14:30:00+02:00;');
    expect(reversed.rows).toEqual([]);
    expect(reversed.errors[0]?.message).toContain('precedere');
    const submillisecond = parseRecord(
      ';Maria;2026-11-09T13:00:00.123456Z;2026-11-09T13:00:00.123455Z;',
    );
    expect(submillisecond.rows).toEqual([]);
    expect(submillisecond.errors[0]?.message).toContain('precedere');
  });

  it.each([
    ['0', 'seconds', 0],
    ['15', 'seconds', 15],
    ['15.0', 'seconds', 15],
    ['1.5', 'minutes', 90],
    ['.5', 'minutes', 30],
    ['0.05', 'minutes', 3],
    ['4.1', 'minutes', 246],
    ['4.1000', 'minutes', 246],
  ] as const)('reads duration %s %s as %s seconds', (value, durationUnit, expected) => {
    const result = parseRecord(`;Maria;;;${value}`, { durationUnit });
    expect(result.errors).toEqual([]);
    expect(result.rows[0]?.durationSeconds).toBe(expected);
  });

  it.each([
    ['-1', 'seconds'],
    ['1.5', 'seconds'],
    ['0.01', 'minutes'],
    ['0.001', 'minutes'],
    ['1:30', 'minutes'],
    ['90s', 'seconds'],
    ['1,5', 'minutes'],
    ['1e2', 'seconds'],
    ['0x10', 'seconds'],
    ['Infinity', 'seconds'],
    ['NaN', 'minutes'],
    ['9007199254740992', 'seconds'],
  ] as const)('rejects invalid duration %s %s', (value, durationUnit) => {
    const result = parseRecord(`;Maria;;;${value}`, { durationUnit });
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toContain('durata');
  });

  it.each([
    'maria@example.test;"Maria;;;',
    'maria@example.test;"Maria"suffix;;;',
    'maria@example.test;Ma"ria";;;',
    'maria@example.test;"Maria"";;;',
  ])('rejects malformed quotes: %s', (record) => {
    const result = parseRecord(record);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toContain('virgolette');
    expect(result.errors[0]?.row).toBe(2);
  });

  it('rejects malformed quotes in the header', () => {
    const result = parseConnectionReport(
      'Email;"Nome"suffix\nmaria@example.test;Maria',
      identityMapping,
    );
    expect(result.rows).toEqual([]);
    expect(result.errors).toEqual([
      { row: 1, message: 'La riga di intestazione contiene virgolette non valide.' },
    ]);
  });

  it('checks the width of every nonblank table row, not just mapped columns', () => {
    const result = parseConnectionReport(
      `${header}\nmaria@example.test;Maria\nmaria@example.test;Maria;;;;extra\nmaria@example.test;Maria;;;`,
      identityMapping,
    );
    expect(result.errors.map((error) => error.row)).toEqual([2, 3]);
    expect(result.rows.map((row) => row.row)).toEqual([4]);
  });

  it('accepts 100 columns and rejects 101 columns', () => {
    const csv = (count: number) =>
      `${Array.from({ length: count }, (_, i) => `C${i}`).join(';')}\n${Array.from(
        { length: count },
        (_, i) => (i === count - 1 ? 'Maria' : ''),
      ).join(';')}`;
    const selected = { ...identityMapping, emailColumn: null, nameColumn: 99 };
    expect(parseConnectionReport(csv(100), selected).errors).toEqual([]);
    const rejected = parseConnectionReport(csv(101), selected);
    expect(rejected.rows).toEqual([]);
    expect(rejected.errors[0]?.message).toContain('100 colonne');
  });

  it('accepts 2000 data rows, ignores blanks, and rejects 2001 without partial import', () => {
    const csv = `Nome\n${'Maria\n'.repeat(2000)}`;
    const selected = { ...identityMapping, emailColumn: null, nameColumn: 0 };
    const accepted = parseConnectionReport(`${csv}\n\n`, selected);
    expect(accepted.errors).toEqual([]);
    expect(accepted.rows).toHaveLength(2000);
    const rejected = parseConnectionReport(`${csv}Maria`, selected);
    expect(rejected.rows).toEqual([]);
    expect(rejected.errors[0]?.message).toContain('2000 righe');
  });

  it('enforces the character limit without counting quoted newlines as records', () => {
    const base = 'Email;Nome;Ignorato\n;Maria;"prima\n';
    const exact = `${base}${'x'.repeat(100_000 - base.length - 1)}"`;
    expect(exact).toHaveLength(100_000);
    expect(parseConnectionReport(exact, identityMapping).errors).toEqual([]);
    const result = parseConnectionReport(`${exact}\n`, identityMapping);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toContain('100000 caratteri');
  });
});

const roster: ConnectionRosterEntry[] = [
  {
    attendanceId: 'attendance_maria',
    displayName: 'Maria Rossi',
    email: '  MARIA@example.test ',
    present: false,
    source: 'paper',
  },
  {
    attendanceId: 'attendance_luca',
    displayName: 'Luca Verdi',
    email: 'luca@example.test',
    present: true,
    source: 'register',
  },
  {
    attendanceId: 'attendance_guest',
    displayName: 'Ospite esterno',
    email: null,
    present: null,
    source: null,
  },
];

function connectionRow(overrides: Partial<ParsedConnectionRow> = {}): ParsedConnectionRow {
  return {
    row: 2,
    email: 'maria@example.test',
    displayName: 'Nome dichiarato dal collegamento',
    firstJoinedAt: '2026-11-09T13:00:00.000Z',
    lastLeftAt: '2026-11-09T14:00:00.000Z',
    durationSeconds: 1200,
    ...overrides,
  };
}

describe('reconcileConnectionReport', () => {
  it('matches only exact normalized email, keeping recorded presence and source unchanged', () => {
    const row = connectionRow({ email: ' MARIA@EXAMPLE.TEST ' });
    const inputRows = structuredClone([row]);
    const inputRoster = structuredClone(roster);
    const result = reconcileConnectionReport(inputRows, inputRoster);
    expect(result.rows).toEqual([
      {
        ...row,
        email: 'maria@example.test',
        attendanceId: 'attendance_maria',
        match: 'matched',
        duplicate: false,
      },
    ]);
    expect(result.comparison).toEqual([
      {
        attendanceId: 'attendance_maria',
        displayName: 'Maria Rossi',
        present: false,
        source: 'paper',
        connection: 'matched',
        firstJoinedAt: row.firstJoinedAt,
        lastLeftAt: row.lastLeftAt,
        durationSeconds: 1200,
      },
      {
        attendanceId: 'attendance_luca',
        displayName: 'Luca Verdi',
        present: true,
        source: 'register',
        connection: 'not_found',
        firstJoinedAt: null,
        lastLeftAt: null,
        durationSeconds: null,
      },
      {
        attendanceId: 'attendance_guest',
        displayName: 'Ospite esterno',
        present: null,
        source: null,
        connection: 'no_account',
        firstJoinedAt: null,
        lastLeftAt: null,
        durationSeconds: null,
      },
    ]);
    expect(inputRows).toEqual([row]);
    expect(inputRoster).toEqual(roster);
  });

  it('does not use names, email aliases, plus tags or dot removal', () => {
    const rows = [
      connectionRow({ email: null, displayName: 'Maria Rossi' }),
      connectionRow({ row: 3, email: 'maria+seduta@example.test', displayName: 'Maria Rossi' }),
      connectionRow({ row: 4, email: 'm.aria@example.test', displayName: 'Maria Rossi' }),
      connectionRow({ row: 5, email: 'alias@example.test', displayName: 'Maria Rossi' }),
      connectionRow({ row: 6, email: 'external@example.test', displayName: 'Ospite esterno' }),
    ];
    const result = reconcileConnectionReport(rows, roster);
    expect(result.rows.map((row) => row.match)).toEqual([
      'missing_email',
      'unmatched',
      'unmatched',
      'unmatched',
      'unmatched',
    ]);
    expect(result.rows.every((row) => row.attendanceId === null)).toBe(true);
    expect(result.comparison.map((entry) => entry.connection)).toEqual([
      'not_found',
      'not_found',
      'no_account',
    ]);
  });

  it('marks every duplicate email but never sums or selects times in the comparison', () => {
    const rows = [
      connectionRow(),
      connectionRow({ row: 3, email: ' MARIA@example.test ', durationSeconds: 600 }),
      connectionRow({ row: 4, email: 'external@example.test' }),
      connectionRow({ row: 5, email: 'EXTERNAL@example.test' }),
    ];
    const result = reconcileConnectionReport(rows, roster);
    expect(result.rows.every((row) => row.duplicate)).toBe(true);
    expect(result.rows.map((row) => row.durationSeconds)).toEqual([1200, 600, 1200, 1200]);
    expect(result.rows.map((row) => row.match)).toEqual([
      'matched',
      'matched',
      'unmatched',
      'unmatched',
    ]);
    expect(result.comparison[0]).toMatchObject({
      connection: 'multiple_records',
      firstJoinedAt: null,
      lastLeftAt: null,
      durationSeconds: null,
    });
  });

  it.each([0, 1, 2])(
    'marks shared roster accounts ambiguous even with %s connection rows',
    (count) => {
      const shared = roster.slice(0, 2).map((entry) => ({ ...entry, email: 'maria@example.test' }));
      const result = reconcileConnectionReport(
        Array.from({ length: count }, (_, index) => connectionRow({ row: index + 2 })),
        shared,
      );
      expect(
        result.rows.every((row) => row.match === 'ambiguous' && row.attendanceId === null),
      ).toBe(true);
      expect(result.rows.every((row) => row.duplicate === count > 1)).toBe(true);
      expect(result.comparison).toHaveLength(2);
      for (const entry of result.comparison) {
        expect(entry).toMatchObject({
          connection: 'ambiguous',
          firstJoinedAt: null,
          lastLeftAt: null,
          durationSeconds: null,
        });
      }
    },
  );

  it('does not consider missing emails duplicates or infer unknown times', () => {
    const rows = [
      connectionRow({ email: null }),
      connectionRow({ row: 3, email: '  ' }),
      connectionRow({
        row: 4,
        firstJoinedAt: null,
        lastLeftAt: null,
        durationSeconds: null,
      }),
    ];
    const result = reconcileConnectionReport(
      rows,
      roster.map((entry) => (entry.email === null ? { ...entry, email: ' ' } : entry)),
    );
    expect(result.rows.every((row) => !row.duplicate)).toBe(true);
    expect(result.rows.slice(0, 2).map((row) => row.match)).toEqual([
      'missing_email',
      'missing_email',
    ]);
    expect(result.comparison[0]).toMatchObject({
      connection: 'matched',
      firstJoinedAt: null,
      lastLeftAt: null,
      durationSeconds: null,
    });
    expect(result.comparison[2]?.connection).toBe('no_account');
  });

  it('handles empty reports and rosters', () => {
    expect(reconcileConnectionReport([], [])).toEqual({ rows: [], comparison: [] });
    expect(reconcileConnectionReport([connectionRow()], []).rows[0]?.match).toBe('unmatched');
    expect(
      reconcileConnectionReport([], roster).comparison.map((entry) => entry.connection),
    ).toEqual(['not_found', 'not_found', 'no_account']);
  });
});
