import type { StaffDecreeText } from '@registro/domain';
import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib';

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 64;
const SIZE = 11;
const LEADING = 15;

/** The text in the font's encoding (WinAnsi): characters it lacks become «?», never an error. */
function encodable(font: PDFFont, text: string): string {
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

/** The words of `text` in lines no wider than `width`. */
function wrap(font: PDFFont, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, SIZE) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Headings of the decree, centred and bold. */
const HEADINGS = new Set(['IL DIRIGENTE SCOLASTICO', 'DECRETA']);

/**
 * The decree of an absence as an A4 PDF (PERS-12): the school on top, the text of the domain
 * (`staffDecreeText`) wrapped, on as many pages as it takes. The dates of the file are the day
 * of the decree, so the same decree gives the same bytes.
 */
export async function staffDecreePdf(
  school: { name: string; ministryCode: string | null },
  text: StaffDecreeText,
  date: string,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const day = new Date(`${date}T12:00:00Z`);
  pdf.setTitle(text.title);
  pdf.setLanguage('it-IT');
  pdf.setProducer('Registro elettronico');
  pdf.setCreator('Registro elettronico');
  pdf.setCreationDate(day);
  pdf.setModificationDate(day);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const width = A4[0] - 2 * MARGIN;
  let page: PDFPage = pdf.addPage(A4);
  let y = A4[1] - MARGIN;
  const draw = (line: string, font: PDFFont, size: number, centred = false) => {
    if (y < MARGIN) {
      page = pdf.addPage(A4);
      y = A4[1] - MARGIN;
    }
    const safe = encodable(font, line);
    const x = centred ? (A4[0] - font.widthOfTextAtSize(safe, size)) / 2 : MARGIN;
    page.drawText(safe, { x, y, size, font, color: rgb(0, 0, 0) });
    y -= size === SIZE ? LEADING : size + 6;
  };

  draw(school.name, bold, 14, true);
  if (school.ministryCode) draw(`Codice meccanografico ${school.ministryCode}`, regular, 9, true);
  y -= 20;
  draw(text.title.toUpperCase(), bold, 13, true);
  y -= 8;
  for (const paragraph of text.paragraphs) {
    if (paragraph === '') {
      y -= LEADING / 2;
      continue;
    }
    if (HEADINGS.has(paragraph)) {
      draw(paragraph, bold, SIZE, true);
      continue;
    }
    for (const line of wrap(regular, encodable(regular, paragraph), width))
      draw(line, regular, SIZE);
    y -= 3;
  }
  return pdf.save();
}
