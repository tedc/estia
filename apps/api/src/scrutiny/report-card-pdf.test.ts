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
