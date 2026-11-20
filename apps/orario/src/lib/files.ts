import { csvRecords, toCsv } from '@registro/domain/src/csv';

/**
 * The text of a sheet to import: a CSV as it is, an Excel file (.xlsx, also as Google Sheets
 * downloads it) turned into CSV, as the register's import does. Only the format changes here: the
 * rows are read by the rules of packages/domain.
 */
export async function sheetRecords(file: File): Promise<Record<string, string>[]> {
  if (!/\.xlsx$/i.test(file.name)) return csvRecords(await file.text()).records;
  // Loaded only when someone picks a spreadsheet: it is not small.
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file);
  const text = toCsv(
    rows.map((row) =>
      row.map((cell) =>
        cell === null || cell === undefined
          ? ''
          : cell instanceof Date
            ? cell.toISOString().slice(0, 10)
            : String(cell),
      ),
    ),
  );
  return csvRecords(text).records;
}

/** Downloads a text as a file, from the page (no server). */
export function downloadText(name: string, text: string, type = 'text/csv;charset=utf-8'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A sheet for spreadsheets: `;`, BOM, quotes where needed (packages/domain `toCsv`). */
export function sheetText(header: readonly string[], rows: readonly (readonly string[])[]): string {
  return toCsv([header, ...rows]);
}
