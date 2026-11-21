import type { ReportCard } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { expectAccessiblePdf } from '../../test/pdf-ua';
import { reportCardPdf } from './report-card-pdf';

const card: ReportCard = {
  school: { name: 'Istituto «Galilei» di Prova', ministryCode: 'FIIS00000A' },
  schoolYear: '2026/27',
  className: '3ª A',
  period: { name: 'Secondo quadrimestre', isFinal: true },
  student: {
    studentId: 'stu_1',
    givenName: 'Ștefan Łukasz',
    familyName: 'Đặng',
    birthDate: '2011-03-04',
  },
  subjects: [
    { subjectId: 'sub_1', name: 'Lingua e letteratura italiana', grade: 7, absentMinutes: 210 },
    { subjectId: 'sub_2', name: 'Matematica', grade: 5, absentMinutes: 0 },
  ],
  behaviourGrade: 9,
  absentMinutes: 210,
  finalAverage: 7,
  credit: 9,
  outcome: 'suspended_judgement',
  debts: [{ subjectName: 'Matematica', grade: 5, note: 'equazioni', recoveryGrade: null }],
  deferred: null,
  closedAt: '2027-06-12T10:00:00.000Z',
};

describe('the PDF of the pagella (A11Y-15)', () => {
  it('is tagged, in Italian, with its title, and the names are real text', async () => {
    const report = expectAccessiblePdf(await reportCardPdf(card), 'Pagella di Ștefan Łukasz Đặng');
    expect(report.pageCount).toBe(1);
    // The name as written, not «?tefan ?ukasz ??ng».
    expect(report.text).toContain('Đặng Ștefan Łukasz');
    expect(report.text).not.toContain('?');
    expect(report.text).toContain('Lingua e letteratura italiana');
    // The grades are a table: a header row, a header cell for each subject.
    expect(report.structTypes).toEqual(expect.arrayContaining(['Table', 'TR', 'TH', 'TD']));
    expect(report.headerScopes.filter((s) => s === 'Column')).toHaveLength(3);
    expect(report.headerScopes.filter((s) => s === 'Row')).toHaveLength(3);
    expect(report.structTypes).toEqual(expect.arrayContaining(['H2', 'L', 'LI', 'LBody']));
  });
});

describe('the pagella with many subjects', () => {
  it('continues the table on the next page with its header row, read once', async () => {
    const subjects = Array.from({ length: 40 }, (_, i) => ({
      subjectId: `sub_${i}`,
      name: `Disciplina di prova numero ${i + 1}`,
      grade: 7,
      absentMinutes: 60,
    }));
    const report = expectAccessiblePdf(
      await reportCardPdf({ ...card, subjects }),
      'Pagella di Ștefan Łukasz Đặng',
    );
    // Not one page per cell: the rows that do not fit go together to the second page.
    expect(report.pageCount).toBe(2);
    expect(report.headerScopes.filter((s) => s === 'Column')).toHaveLength(3);
    expect(report.headerScopes.filter((s) => s === 'Row')).toHaveLength(41);
    expect(report.text).toContain('Disciplina di prova numero 40');
    expect(report.text).toContain('Carenze da recuperare');
  });
});
