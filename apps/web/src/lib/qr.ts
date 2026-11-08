/** Modules of quiet zone around a QR code, as the standard asks. */
export const QR_QUIET_ZONE = 4;

/**
 * The SVG path of a QR code from the rows the API sends (`qrRows`: «1» dark, «0» light), one unit
 * per module, shifted by the quiet zone: the viewBox is `rows.length + 8` units wide.
 */
export function qrPath(rows: readonly string[]): string {
  let path = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++)
      if (row[x] === '1') path += `M${x + QR_QUIET_ZONE} ${y + QR_QUIET_ZONE}h1v1h-1z`;
  });
  return path;
}

/** The notice code as pagoPA prints it, by four digits: `3010 0000 0000 1234 56`. */
export function groupedNoticeCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, '$1 ');
}
