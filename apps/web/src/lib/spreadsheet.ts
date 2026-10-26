/**
 * The text of a file to import: a CSV as it is, an Excel file (.xlsx, also as Google Sheets
 * downloads it) turned into the same CSV the API reads. Only the format changes here: the API
 * checks every line, as for a CSV.
 */
export async function importText(file: File): Promise<string> {
  if (!/\.xlsx$/i.test(file.name)) return file.text();
  // Loaded only when someone picks a spreadsheet: it is not small.
  const { readSheet } = await import('read-excel-file/browser');
  const rows = await readSheet(file);
  return rows.map((row) => row.map((cell) => quote(cellText(cell))).join(';')).join('\n');
}

function cellText(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  // Excel keeps dates as days: the library gives them back at midnight UTC.
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell);
}

function quote(field: string): string {
  return /[;"\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field;
}
