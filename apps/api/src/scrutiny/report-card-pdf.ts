import type { ReportCard } from '@registro/contracts';
import { italianDate, TaggedPdf } from '../common/pdf';

const OUTCOME_LABELS: Record<string, string> = {
  admitted: 'Ammesso alla classe successiva',
  not_admitted: 'Non ammesso alla classe successiva',
  suspended_judgement: 'Giudizio sospeso',
  year_not_valid: 'Anno scolastico non valido per le assenze',
};

/** The title of the file, shown by the reader in place of the file name. */
export const reportCardTitle = (card: ReportCard) =>
  `Pagella di ${card.student.givenName} ${card.student.familyName}`;

/**
 * The pagella as a tagged PDF (A11Y-15), one A4 page for a usual number of subjects: the school,
 * the student, the grades of the period as a table (continued on the next page when long), the behaviour, the absences and, in the final scrutinio, the outcome,
 * the credit and the debts. Built from the same data as `GET /scrutinies/:id/report-cards/:studentId`,
 * which the register shows also as a page.
 */
export async function reportCardPdf(card: ReportCard): Promise<Uint8Array> {
  const pdf = new TaggedPdf({ title: reportCardTitle(card) });
  const { root } = pdf;
  const left = 56;
  const width = 484;

  let y = pdf.text(
    root,
    'P',
    card.school.name,
    { x: left, y: 44, width },
    { font: 'bold', size: 14 },
  );
  y = pdf.text(
    root,
    'P',
    `Codice meccanografico ${card.school.ministryCode}`,
    { x: left, y, width },
    { size: 9 },
  );
  y = pdf.text(
    root,
    'H1',
    `Documento di valutazione, anno scolastico ${card.schoolYear}`,
    { x: left, y: y + 16, width },
    { font: 'bold', size: 13 },
  );
  y = pdf.text(
    root,
    'P',
    `${card.period.name}${card.period.isFinal ? ' (scrutinio finale)' : ''}, classe ${card.className}`,
    { x: left, y: y + 2, width },
    { size: 11 },
  );
  // The student and the birth date on one line, read as one sentence.
  const top = y + 10;
  pdf.block(root, 'P', () => {
    pdf.paint(
      `${card.student.familyName} ${card.student.givenName}`,
      { x: left, y: top, width: 270 },
      {
        font: 'bold',
        size: 11,
      },
    );
    const nameEnd = pdf.doc.y;
    pdf.paint(
      `nata/o il ${italianDate(card.student.birthDate)}`,
      { x: 330, y: top, width: 210 },
      { size: 11 },
    );
    y = Math.max(nameEnd, pdf.doc.y);
  });

  // Hours of absence per subject (REG-9), when the school shows them.
  const perSubject = card.subjects.some((s) => typeof s.absentMinutes === 'number');
  const columns = [
    { header: 'Disciplina', x: left, width: 345 },
    { header: 'Voto', x: 410, width: 45 },
    ...(perSubject ? [{ header: 'Ore di assenza', x: 460, width: 84 }] : []),
  ];
  const rows = card.subjects.map((s) => [
    s.name,
    String(s.grade),
    ...(perSubject ? [typeof s.absentMinutes === 'number' ? hoursText(s.absentMinutes) : '–'] : []),
  ]);
  rows.push(['Comportamento', String(card.behaviourGrade), ...(perSubject ? ['–'] : [])]);
  y = pdf.table(root, { y: y + 16, columns, rows, rowHeaders: true, size: 11 });

  const hours = Math.floor(card.absentMinutes / 60);
  const minutes = card.absentMinutes % 60;
  y = pdf.text(
    root,
    'P',
    `Assenze: ${hours} ore${minutes ? ` e ${minutes} minuti` : ''}`,
    { x: left, y: y + 10, width },
    { size: 11 },
  );
  if (card.finalAverage !== null)
    y = pdf.text(
      root,
      'P',
      `Media dei voti: ${card.finalAverage.toFixed(2).replace('.', ',')}`,
      { x: left, y: y + 4, width },
      { size: 11 },
    );
  if (card.credit !== null)
    y = pdf.text(
      root,
      'P',
      `Credito scolastico: ${card.credit}`,
      { x: left, y: y + 4, width },
      { size: 11 },
    );
  if (card.outcome)
    y = pdf.text(
      root,
      'P',
      `Esito: ${OUTCOME_LABELS[card.outcome] ?? card.outcome}`,
      { x: left, y: y + 4, width },
      { font: 'bold', size: 11 },
    );
  if (card.debts.length > 0) {
    y = pdf.text(
      root,
      'H2',
      'Carenze da recuperare',
      { x: left, y: y + 12, width },
      { font: 'bold', size: 11 },
    );
    pdf.group(root, 'L', (list) => {
      for (const d of card.debts)
        pdf.group(list, 'LI', (item) => {
          y = pdf.text(
            item,
            'LBody',
            `${d.subjectName}: voto ${d.grade}${d.note ? `, ${d.note}` : ''}`,
            { x: left, y: y + 2, width },
            { size: 10 },
          );
        });
    });
  }
  return pdf.finish();
}

/** «3» or «3,5»: hours of absence, at most one decimal. */
export function hoursText(minutes: number): string {
  const h = Math.round((minutes / 60) * 10) / 10;
  return String(h).replace('.', ',');
}
