import type { PDFFont } from 'pdf-lib';

/** The text in the font's encoding (WinAnsi): characters it lacks become «?», never an error. */
export function encodable(font: PDFFont, text: string): string {
  let out = '';
  for (const ch of text.normalize('NFC')) {
    try {
      font.encodeText(ch);
      out += ch;
    } catch {
      out += '?';
    }
  }
  return out;
}

/** A4 portrait, in PDF points. */
export const A4: [number, number] = [595.28, 841.89];

/** A date `YYYY-MM-DD` as `DD/MM/YYYY`. */
export const italianDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** An instant as date and time in Italy. */
export function italianInstant(iso: string): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** Cents as euro, Italian style: `1.250,00 €`. */
export function euroText(cents: number): string {
  const [whole = '0', decimals = '00'] = (cents / 100).toFixed(2).split('.');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${decimals} €`;
}
