const MAX_CHARACTERS = 100_000;
const MAX_COLUMNS = 100;
const MAX_ROWS = 2_000;
const SEPARATORS = ['\t', ';', ','] as const;

export interface ConnectionColumnMapping {
  /** Logical CSV records, one-based, including blank records but not newlines inside cells. */
  headerRow: number;
  emailColumn: number | null;
  nameColumn: number | null;
  joinedColumn: number | null;
  leftColumn: number | null;
  durationColumn: number | null;
  durationUnit: 'seconds' | 'minutes';
}

export interface ParsedConnectionRow {
  row: number;
  email: string | null;
  displayName: string | null;
  firstJoinedAt: string | null;
  lastLeftAt: string | null;
  durationSeconds: number | null;
}

export interface ConnectionRosterEntry {
  attendanceId: string;
  displayName: string;
  email: string | null;
  present: boolean | null;
  source: string | null;
}

export interface ConnectionReportRow extends ParsedConnectionRow {
  attendanceId: string | null;
  match: 'matched' | 'unmatched' | 'missing_email' | 'ambiguous';
  duplicate: boolean;
}

export interface ConnectionComparison {
  attendanceId: string;
  displayName: string;
  present: boolean | null;
  source: string | null;
  connection: 'matched' | 'not_found' | 'multiple_records' | 'no_account' | 'ambiguous';
  firstJoinedAt: string | null;
  lastLeftAt: string | null;
  durationSeconds: number | null;
}

/** Provider exports describe connections, never presence or a school's attendance threshold. */
export function parseConnectionReport(
  csv: string,
  mapping: ConnectionColumnMapping,
): {
  columns: string[];
  errors: { row: number; message: string }[];
  rows: ParsedConnectionRow[];
} {
  const result: ReturnType<typeof parseConnectionReport> = { columns: [], errors: [], rows: [] };
  const fail = (row: number, message: string) => result.errors.push({ row, message });
  if (csv.length > MAX_CHARACTERS) {
    fail(1, 'Il file supera il limite di 100000 caratteri.');
    return result;
  }
  if (!Number.isInteger(mapping.headerRow) || mapping.headerRow < 1 || mapping.headerRow > 100) {
    fail(1, 'La riga di intestazione deve essere un numero intero tra 1 e 100.');
    return result;
  }

  // parseCsv guesses from the first physical line and accepts malformed quotes. These exports
  // need a selected logical header after a preamble, and strict validation before any import.
  const { records, unclosedRow } = splitRecords(csv.replace(/^\uFEFF/, ''));
  if (unclosedRow !== null) {
    fail(unclosedRow, 'Il file contiene un campo con virgolette non chiuse.');
    return result;
  }
  const header = records[mapping.headerRow - 1];
  if (header === undefined || header.trim() === '') {
    fail(mapping.headerRow, 'La riga di intestazione selezionata è vuota o non esiste.');
    return result;
  }
  const separator = separatorOf(header);
  const columns = readRecord(header, separator);
  if (columns === null) {
    fail(mapping.headerRow, 'La riga di intestazione contiene virgolette non valide.');
    return result;
  }
  result.columns = columns.map((column) => column.trim());
  if (columns.length > MAX_COLUMNS) {
    fail(mapping.headerRow, 'Il file supera il limite di 100 colonne.');
    return result;
  }
  if (columns.every((column) => column.trim() === '')) {
    fail(mapping.headerRow, 'La riga di intestazione selezionata è vuota.');
    return result;
  }
  const selected = [
    mapping.emailColumn,
    mapping.nameColumn,
    mapping.joinedColumn,
    mapping.leftColumn,
    mapping.durationColumn,
  ].filter((column) => column !== null);
  if (
    selected.some((column) => !Number.isInteger(column) || column < 0 || column >= columns.length)
  ) {
    fail(mapping.headerRow, 'Una colonna selezionata non esiste nella riga di intestazione.');
  }
  if (new Set(selected).size !== selected.length) {
    fail(mapping.headerRow, 'La stessa colonna non può essere associata a più campi.');
  }
  if (mapping.emailColumn === null && mapping.nameColumn === null) {
    fail(
      mapping.headerRow,
      'Seleziona almeno la colonna dell’email o del nome prima di importare.',
    );
  }
  if (mapping.durationUnit !== 'seconds' && mapping.durationUnit !== 'minutes') {
    fail(mapping.headerRow, 'L’unità della durata deve essere secondi o minuti.');
  }
  if (result.errors.length > 0) return result;

  let rowCount = 0;
  for (let index = mapping.headerRow; index < records.length; index++) {
    const record = records[index] ?? '';
    if (record.trim() === '') continue;
    const row = index + 1;
    const cells = readRecord(record, separator);
    if (cells?.every((cell) => cell.trim() === '')) continue;
    rowCount++;
    if (rowCount > MAX_ROWS) {
      fail(row, 'Il file supera il limite di 2000 righe di dati.');
      result.rows = [];
      return result;
    }
    if (cells === null) {
      fail(row, 'La riga contiene virgolette non valide.');
      continue;
    }
    if (cells.length !== columns.length) {
      fail(row, 'Il numero di colonne della riga non corrisponde all’intestazione.');
      continue;
    }
    const value = (column: number | null) =>
      column === null ? null : cells[column]?.trim() || null;
    const email = normalizedEmail(value(mapping.emailColumn));
    const displayName = value(mapping.nameColumn);
    const joined = value(mapping.joinedColumn);
    const left = value(mapping.leftColumn);
    const duration = value(mapping.durationColumn);
    const joinedTime = joined === null ? null : parseTime(joined);
    const leftTime = left === null ? null : parseTime(left);
    const firstJoinedAt = joinedTime?.value ?? null;
    const lastLeftAt = leftTime?.value ?? null;
    const durationSeconds =
      duration === null ? null : parseDuration(duration, mapping.durationUnit);
    const errorCount = result.errors.length;

    if (email === null && displayName === null) fail(row, 'La riga non contiene né email né nome.');
    if (email !== null && (email.length > 254 || !validEmail(email))) {
      fail(row, 'L’email non è valida o supera il limite di 254 caratteri.');
    }
    if (displayName !== null && displayName.length > 200) {
      fail(row, 'Il nome supera il limite di 200 caratteri.');
    }
    if (joined !== null && firstJoinedAt === null) {
      fail(
        row,
        joinedTime?.error === 'precision'
          ? 'La precisione dell’ingresso non può superare 6 cifre decimali nei secondi.'
          : 'L’ingresso deve essere una data ISO 8601 valida con fuso orario esplicito.',
      );
    }
    if (left !== null && lastLeftAt === null) {
      fail(
        row,
        leftTime?.error === 'precision'
          ? 'La precisione dell’uscita non può superare 6 cifre decimali nei secondi.'
          : 'L’uscita deve essere una data ISO 8601 valida con fuso orario esplicito.',
      );
    }
    if (firstJoinedAt !== null && lastLeftAt !== null && timeBefore(lastLeftAt, firstJoinedAt)) {
      fail(row, 'L’uscita non può precedere l’ingresso.');
    }
    if (duration !== null && durationSeconds === null) {
      fail(row, 'La durata deve corrispondere a un numero intero non negativo di secondi.');
    }
    if (result.errors.length === errorCount) {
      result.rows.push({ row, email, displayName, firstJoinedAt, lastLeftAt, durationSeconds });
    }
  }
  return result;
}

/** Exact email matches only: reconnects remain separate, and never rewrite attendance. */
export function reconcileConnectionReport(
  rows: ParsedConnectionRow[],
  roster: ConnectionRosterEntry[],
): { rows: ConnectionReportRow[]; comparison: ConnectionComparison[] } {
  const accounts = new Map<string, ConnectionRosterEntry[]>();
  const records = new Map<string, ParsedConnectionRow[]>();
  for (const entry of roster) {
    const email = normalizedEmail(entry.email);
    if (email === null) continue;
    const candidates = accounts.get(email) ?? [];
    candidates.push(entry);
    accounts.set(email, candidates);
  }
  for (const row of rows) {
    const email = normalizedEmail(row.email);
    if (email === null) continue;
    const connections = records.get(email) ?? [];
    connections.push(row);
    records.set(email, connections);
  }
  return {
    rows: rows.map((row): ConnectionReportRow => {
      const email = normalizedEmail(row.email);
      const candidates = email === null ? [] : (accounts.get(email) ?? []);
      return {
        ...row,
        email,
        attendanceId: candidates.length === 1 ? (candidates[0]?.attendanceId ?? null) : null,
        match:
          email === null
            ? 'missing_email'
            : candidates.length > 1
              ? 'ambiguous'
              : candidates.length === 1
                ? 'matched'
                : 'unmatched',
        duplicate: email !== null && (records.get(email)?.length ?? 0) > 1,
      };
    }),
    comparison: roster.map((entry): ConnectionComparison => {
      const email = normalizedEmail(entry.email);
      const connections = email === null ? [] : (records.get(email) ?? []);
      const connection: ConnectionComparison['connection'] =
        email === null
          ? 'no_account'
          : (accounts.get(email)?.length ?? 0) > 1
            ? 'ambiguous'
            : connections.length > 1
              ? 'multiple_records'
              : connections.length === 1
                ? 'matched'
                : 'not_found';
      const record = connection === 'matched' ? connections[0] : null;
      return {
        attendanceId: entry.attendanceId,
        displayName: entry.displayName,
        present: entry.present,
        source: entry.source,
        connection,
        firstJoinedAt: record?.firstJoinedAt ?? null,
        lastLeftAt: record?.lastLeftAt ?? null,
        durationSeconds: record?.durationSeconds ?? null,
      };
    }),
  };
}

function normalizedEmail(email: string | null): string | null {
  return email?.trim().toLowerCase() || null;
}

function validEmail(email: string): boolean {
  const local = email.split('@')[0] ?? '';
  return (
    !local.startsWith('.') &&
    !local.endsWith('.') &&
    !local.includes('..') &&
    /^[^\s@<>(),;:"\\]+@[^\s@.<>(),;:"\\]+(?:\.[^\s@.<>(),;:"\\]+)+$/.test(email)
  );
}

function splitRecords(source: string): { records: string[]; unclosedRow: number | null } {
  const records: string[] = [];
  let start = 0;
  let quoted = false;
  for (let index = 0; index < source.length; index++) {
    const char = source[index];
    if (char === '"') {
      if (quoted && source[index + 1] === '"') index++;
      else quoted = !quoted;
    } else if (!quoted && (char === '\r' || char === '\n')) {
      records.push(source.slice(start, index));
      if (char === '\r' && source[index + 1] === '\n') index++;
      start = index + 1;
    }
  }
  if (quoted) return { records, unclosedRow: records.length + 1 };
  if (start < source.length) records.push(source.slice(start));
  return { records, unclosedRow: null };
}

function separatorOf(header: string): string {
  const counts = new Map<string, number>(SEPARATORS.map((separator) => [separator, 0]));
  let quoted = false;
  for (let index = 0; index < header.length; index++) {
    const char = header[index] ?? '';
    if (char === '"') {
      if (quoted && header[index + 1] === '"') index++;
      else quoted = !quoted;
    } else if (!quoted && counts.has(char)) counts.set(char, (counts.get(char) ?? 0) + 1);
  }
  return SEPARATORS.reduce((best, candidate) =>
    (counts.get(candidate) ?? 0) > (counts.get(best) ?? 0) ? candidate : best,
  );
}

function readRecord(record: string, separator: string): string[] | null {
  const cells: string[] = [];
  let field = '';
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start';
  for (let index = 0; index < record.length; index++) {
    const char = record[index] ?? '';
    if (state === 'quoted') {
      if (char === '"' && record[index + 1] === '"') {
        field += '"';
        index++;
      } else if (char === '"') state = 'closed';
      else field += char;
    } else if (char === separator) {
      cells.push(field);
      field = '';
      state = 'start';
    } else if (char === '"' && state === 'start') state = 'quoted';
    else if (char === '"' || state === 'closed') return null;
    else {
      field += char;
      state = 'plain';
    }
  }
  if (state === 'quoted') return null;
  cells.push(field);
  return cells;
}

type ParsedConnectionTime =
  | { value: string; error: null }
  | { value: null; error: 'invalid' | 'precision' };

/** Validate the calendar before Date.parse, which otherwise rolls dates such as 30 February. */
function parseTime(value: string): ParsedConnectionTime {
  const parts =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-](\d{2}):?(\d{2}))$/.exec(
      value,
    );
  if (parts === null) return { value: null, error: 'invalid' };
  // PostgreSQL stores microseconds: greater precision would round the evidence on persistence.
  if ((parts[7]?.length ?? 0) > 6) return { value: null, error: 'precision' };
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > (days[month - 1] ?? 0) ||
    Number(parts[4]) > 23 ||
    Number(parts[5]) > 59 ||
    Number(parts[6] ?? 0) > 59 ||
    Number(parts[9] ?? 0) > 23 ||
    Number(parts[10] ?? 0) > 59
  ) {
    return { value: null, error: 'invalid' };
  }
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return { value: null, error: 'invalid' };
  // Keep sub-millisecond precision from the export, rather than silently rounding its times.
  return {
    value: `${new Date(time).toISOString().slice(0, -5)}.${(parts[7] ?? '').padEnd(3, '0')}Z`,
    error: null,
  };
}

function timeBefore(left: string, right: string): boolean {
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  if (leftTime !== rightTime) return leftTime < rightTime;
  const leftFraction = left.split('.')[1]?.slice(0, -1) ?? '';
  const rightFraction = right.split('.')[1]?.slice(0, -1) ?? '';
  const width = Math.max(leftFraction.length, rightFraction.length);
  return leftFraction.padEnd(width, '0') < rightFraction.padEnd(width, '0');
}

function parseDuration(
  value: string,
  unit: ConnectionColumnMapping['durationUnit'],
): number | null {
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(value)) return null;
  const [whole = '', decimal = ''] = value.split('.');
  const fraction = decimal.replace(/0+$/, '');
  // A whole second in decimal minutes has at most two fractional digits; use integer
  // arithmetic so values such as 4.1 minutes do not fail because of floating-point error.
  if (fraction.length > (unit === 'minutes' ? 2 : 0)) return null;
  const factor = unit === 'minutes' ? 60 : 1;
  const hundredths = Number(fraction.padEnd(2, '0')) * factor;
  if (hundredths % 100 !== 0) return null;
  const seconds = Number(whole || '0') * factor + hundredths / 100;
  return Number.isSafeInteger(seconds) ? seconds : null;
}
