import type { StaffDecreeText } from '@registro/domain';
import { A4, TaggedPdf } from '../common/pdf';

const MARGIN = 64;
const SIZE = 11;

/** Headings of the decree, centred and bold. */
const HEADINGS = new Set(['IL DIRIGENTE SCOLASTICO', 'DECRETA']);

/**
 * The decree of an absence as a tagged A4 PDF (PERS-12, A11Y-15): the school on top, the title
 * as heading, the text of the domain (`staffDecreeText`) in paragraphs, «IL DIRIGENTE
 * SCOLASTICO» and «DECRETA» as headings, on as many pages as it takes. The dates of the file are
 * the day of the decree, so the same decree gives the same bytes.
 */
export async function staffDecreePdf(
  school: { name: string; ministryCode: string | null },
  text: StaffDecreeText,
  date: string,
): Promise<Uint8Array> {
  const pdf = new TaggedPdf({
    title: text.title,
    date: new Date(`${date}T12:00:00Z`),
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
  });
  const { root, doc } = pdf;
  const width = A4[0] - 2 * MARGIN;
  const at = { x: MARGIN, width };

  doc.y = MARGIN - 10;
  pdf.text(root, 'P', school.name, at, { font: 'bold', size: 14, align: 'center' });
  if (school.ministryCode)
    pdf.text(root, 'P', `Codice meccanografico ${school.ministryCode}`, at, {
      size: 9,
      align: 'center',
    });
  doc.y += 20;
  pdf.text(root, 'H1', text.title.toUpperCase(), at, { font: 'bold', size: 13, align: 'center' });
  doc.y += 8;
  // The signature at the end («IL DIRIGENTE SCOLASTICO») looks like a heading but is not one.
  const last = text.paragraphs.findLastIndex((p) => p !== '');
  for (const [i, paragraph] of text.paragraphs.entries()) {
    if (paragraph === '') {
      doc.y += 7;
      continue;
    }
    pdf.ensure(SIZE + 6);
    if (HEADINGS.has(paragraph)) {
      const type = i === last ? 'P' : 'H2';
      pdf.text(root, type, paragraph, at, { font: 'bold', size: SIZE, align: 'center' });
      continue;
    }
    pdf.text(root, 'P', paragraph, at, { size: SIZE, lineGap: 1.5 });
    doc.y += 3;
  }
  return pdf.finish();
}
