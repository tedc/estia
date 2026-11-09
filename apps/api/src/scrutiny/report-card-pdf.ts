import type { ReportCard } from '@registro/contracts';
import { PDFDocument, type PDFFont, rgb, StandardFonts } from 'pdf-lib';
import { A4, encodable, italianDate } from '../common/pdf';

const OUTCOME_LABELS: Record<string, string> = {
  admitted: 'Ammesso alla classe successiva',
  not_admitted: 'Non ammesso alla classe successiva',
  suspended_judgement: 'Giudizio sospeso',
  year_not_valid: 'Anno scolastico non valido per le assenze',
};

/**
 * The pagella as a PDF of one A4 page: the school, the student, the grades of the period, the
 * behaviour, the absences and, in the final scrutinio, the outcome, the credit and the debts.
 * Built from the same data as `GET /scrutinies/:id/report-cards/:studentId`.
 */
export async function reportCardPdf(card: ReportCard): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Pagella di ${card.student.givenName} ${card.student.familyName}`);
  pdf.setLanguage('it-IT');
  pdf.setProducer('Registro elettronico');
  const page = pdf.addPage(A4);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let y = 790;
  const line = (text: string, options: { font?: PDFFont; size?: number; x?: number } = {}) => {
    const font = options.font ?? regular;
    page.drawText(encodable(font, text), {
      x: options.x ?? 56,
      y,
      size: options.size ?? 11,
      font,
      color: rgb(0, 0, 0),
    });
  };
  const next = (gap = 16) => {
    y -= gap;
  };

  line(card.school.name, { font: bold, size: 14 });
  next(16);
  line(`Codice meccanografico ${card.school.ministryCode}`, { size: 9 });
  next(28);
  line(`Documento di valutazione, anno scolastico ${card.schoolYear}`, { font: bold, size: 13 });
  next(18);
  line(
    `${card.period.name}${card.period.isFinal ? ' (scrutinio finale)' : ''}, classe ${card.className}`,
  );
  next(24);
  line(`${card.student.familyName} ${card.student.givenName}`, { font: bold });
  line(`nata/o il ${italianDate(card.student.birthDate)}`, { x: 330 });
  next(30);

  // Hours of absence per subject (REG-9), when the school shows them.
  const perSubject = card.subjects.some((s) => typeof s.absentMinutes === 'number');
  line('Disciplina', { font: bold });
  line('Voto', { font: bold, x: 430 });
  if (perSubject) line('Ore di assenza', { font: bold, x: 470 });
  next(6);
  page.drawLine({ start: { x: 56, y }, end: { x: 540, y }, thickness: 0.5 });
  next(14);
  for (const s of card.subjects) {
    line(s.name);
    line(String(s.grade), { x: 430 });
    if (perSubject && typeof s.absentMinutes === 'number')
      line(hoursText(s.absentMinutes), { x: 470 });
    next();
  }
  line('Comportamento');
  line(String(card.behaviourGrade), { x: 430 });
  next(24);
  const hours = Math.floor(card.absentMinutes / 60);
  const minutes = card.absentMinutes % 60;
  line(`Assenze: ${hours} ore${minutes ? ` e ${minutes} minuti` : ''}`);
  next(20);
  if (card.finalAverage !== null) {
    line(`Media dei voti: ${card.finalAverage.toFixed(2).replace('.', ',')}`);
    next();
  }
  if (card.credit !== null) {
    line(`Credito scolastico: ${card.credit}`);
    next();
  }
  if (card.outcome) {
    line(`Esito: ${OUTCOME_LABELS[card.outcome] ?? card.outcome}`, { font: bold });
    next(20);
  }
  if (card.debts.length > 0) {
    line('Carenze da recuperare', { font: bold });
    next();
    for (const d of card.debts) {
      line(`${d.subjectName}: voto ${d.grade}${d.note ? `, ${d.note}` : ''}`, { size: 10 });
      next(14);
    }
  }
  return pdf.save();
}

/** «3» or «3,5»: hours of absence, at most one decimal. */
export function hoursText(minutes: number): string {
  const h = Math.round((minutes / 60) * 10) / 10;
  return String(h).replace('.', ',');
}
