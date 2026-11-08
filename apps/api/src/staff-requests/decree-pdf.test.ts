import {
  DEFAULT_STAFF_ABSENCE_RULES,
  staffAbsenceEffects,
  staffDecreeText,
} from '@registro/domain';
import { describe, expect, it } from 'vitest';
import { staffDecreePdf } from './decree-pdf';

const absence = { kind: 'illness' as const, startsOn: '2026-11-02', endsOn: '2026-11-04' };
const text = staffDecreeText({
  schoolName: 'Istituto di prova',
  applicantName: 'Maria Rossi',
  ...absence,
  fromSlot: null,
  toSlot: null,
  minutes: null,
  requestSignature: '0000012/2026',
  requestDate: '2026-11-02',
  approvalSignature: null,
  // A long line wraps; a character outside WinAnsi becomes «?», never an error.
  preamble: [`VISTO ${'il regolamento interno della scuola '.repeat(6)}→`],
  effects: staffAbsenceEffects(DEFAULT_STAFF_ABSENCE_RULES, null, [absence], absence),
  date: '2026-11-08',
});

describe('the PDF of a decree (PERS-12)', () => {
  it('is a PDF, the same bytes for the same decree', async () => {
    const school = { name: 'Istituto di prova', ministryCode: 'FIIS00000A' };
    const first = await staffDecreePdf(school, text, '2026-11-08');
    const again = await staffDecreePdf(school, text, '2026-11-08');
    expect(Buffer.from(first).subarray(0, 4).toString()).toBe('%PDF');
    expect(Buffer.from(first).equals(Buffer.from(again))).toBe(true);
  });
});
