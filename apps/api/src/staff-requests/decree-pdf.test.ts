import {
  DEFAULT_STAFF_ABSENCE_RULES,
  staffAbsenceEffects,
  staffDecreeText,
} from '@registro/domain';
import { describe, expect, it } from 'vitest';
import { expectAccessiblePdf, readAloud } from '../../test/pdf-ua';
import { staffDecreePdf } from './decree-pdf';

const absence = { kind: 'illness' as const, startsOn: '2026-11-02', endsOn: '2026-11-04' };
const text = staffDecreeText({
  schoolName: 'Istituto di prova',
  applicantName: 'Ștefan Łukasz Đặng',
  ...absence,
  fromSlot: null,
  toSlot: null,
  minutes: null,
  requestSignature: '0000012/2026',
  requestDate: '2026-11-02',
  approvalSignature: null,
  // A long line wraps, onto a second page when the first is full.
  preamble: Array.from(
    { length: 14 },
    (_, i) => `VISTO ${'il regolamento interno della scuola '.repeat(6)}n. ${i + 1}`,
  ),
  effects: staffAbsenceEffects(DEFAULT_STAFF_ABSENCE_RULES, null, [absence], absence),
  date: '2026-11-08',
});
const school = { name: 'Istituto di prova', ministryCode: 'FIIS00000A' };

describe('the PDF of a decree (PERS-12)', () => {
  it('is a PDF, the same bytes for the same decree', async () => {
    const first = await staffDecreePdf(school, text, '2026-11-08');
    const again = await staffDecreePdf(school, text, '2026-11-08');
    expect(Buffer.from(first).subarray(0, 4).toString()).toBe('%PDF');
    expect(Buffer.from(first).equals(Buffer.from(again))).toBe(true);
  });

  it('is tagged on every page, with the name as written (A11Y-15)', async () => {
    const report = expectAccessiblePdf(
      await staffDecreePdf(school, text, '2026-11-08'),
      text.title,
    );
    expect(report.pageCount).toBeGreaterThan(1);
    expect(report.text).toContain('Ștefan Łukasz Đặng');
    expect(report.text).not.toContain('?tefan');
    const headings = report.reading.filter((l) => l.type === 'H2').map((l) => l.text);
    expect(headings).toEqual(['IL DIRIGENTE SCOLASTICO', 'DECRETA']);
    // The paragraph split across two pages is one element, read whole.
    const read = readAloud(report);
    expect(read.indexOf('IL DIRIGENTE SCOLASTICO')).toBeLessThan(read.indexOf('DECRETA'));
  });
});
