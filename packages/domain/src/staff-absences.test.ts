import { describe, expect, it } from 'vitest';
import { addMonths } from './cover';
import {
  checkStaffAbsenceRules,
  DEFAULT_STAFF_ABSENCE_RULES,
  employmentGroupOf,
  illnessWindow,
  type PastAbsence,
  type StaffAbsenceRules,
  staffAbsenceCounts,
  staffAbsenceEffects,
  staffDecreeSubject,
  staffDecreeText,
} from './staff-absences';

const ill = (startsOn: string, endsOn: string): PastAbsence => ({
  kind: 'illness',
  startsOn,
  endsOn,
});
const rules = DEFAULT_STAFF_ABSENCE_RULES;

describe('the groups of contracts', () => {
  it('puts the yearly substitutes together and reads an unknown contract as permanent', () => {
    expect(employmentGroupOf('fixed_term_august')).toBe('fixed_term');
    expect(employmentGroupOf('fixed_term_june')).toBe('fixed_term');
    expect(employmentGroupOf('short_term')).toBe('short_term');
    expect(employmentGroupOf('other')).toBe('permanent');
    expect(employmentGroupOf(null)).toBe('permanent');
  });
});

describe('the window of the comporto', () => {
  it('ends on the day and starts the day after three years before', () => {
    expect(illnessWindow('2026-11-08', 36)).toEqual({ from: '2023-11-09', to: '2026-11-08' });
    expect(addMonths('2024-03-31', -1)).toBe('2024-02-29');
    expect(addMonths('2026-01-15', -13)).toBe('2024-12-15');
  });
});

describe('the counts of a person', () => {
  it('counts calendar days of illness in the triennio, by pay band', () => {
    // 280 days of illness: 270 at full pay, then 10 at 90%.
    const absences = [ill('2025-09-01', '2026-06-07')];
    const counts = staffAbsenceCounts(rules, 'permanent', absences, '2026-06-30', 32);
    expect(counts.illness.days).toBe(280);
    expect(counts.illness.remainingDays).toBe(260);
    expect(counts.illness.nextDayPercent).toBe(90);
    expect(counts.illnessDaysByPay).toEqual([
      { percent: 100, days: 270 },
      { percent: 90, days: 10 },
    ]);
    expect(counts.unpaidDays).toBe(0);
  });

  it('pays a fixed-term substitute a month in full, two at half, then nothing', () => {
    const absences = [ill('2025-09-01', '2025-12-31')];
    const counts = staffAbsenceCounts(rules, 'fixed_term_june', absences, '2026-01-10', 32);
    expect(counts.employmentGroup).toBe('fixed_term');
    expect(counts.illnessDaysByPay).toEqual([
      { percent: 100, days: 30 },
      { percent: 50, days: 60 },
      { percent: 0, days: 32 },
    ]);
    expect(counts.unpaidDays).toBe(32);
    // The unpaid days reduce ferie (32 × 32 / 365, rounded) and seniority.
    expect(counts.holidayReductionDays).toBe(3);
    expect(counts.seniorityReductionDays).toBe(32);
    expect(counts.illness.nextDayPercent).toBe(0);
  });

  it('forgets the illness older than the window', () => {
    const absences = [ill('2022-09-01', '2022-09-30'), ill('2026-10-01', '2026-10-02')];
    const counts = staffAbsenceCounts(rules, 'permanent', absences, '2026-11-08', 32);
    expect(counts.illness.days).toBe(2);
  });

  it('withholds the first ten days of each illness event, a continuation being the same', () => {
    const absences = [
      ill('2026-10-01', '2026-10-05'),
      ill('2026-10-06', '2026-10-12'),
      ill('2026-11-02', '2026-11-03'),
    ];
    const counts = staffAbsenceCounts(rules, 'permanent', absences, '2026-11-08', 32);
    expect(counts.firstDaysWithheld).toBe(12);
  });

  it('withholds a strike and reduces ferie and seniority only for the kinds the school chose', () => {
    const absences: PastAbsence[] = [
      { kind: 'strike', startsOn: '2026-10-10', endsOn: '2026-10-10' },
      { kind: 'leave', startsOn: '2026-11-01', endsOn: '2026-12-31' },
    ];
    const before = staffAbsenceCounts(rules, 'permanent', absences, '2026-11-08', 32);
    expect(before).toMatchObject({
      unpaidDays: 1,
      holidayReductionDays: 0,
      seniorityReductionDays: 0,
    });
    const school: StaffAbsenceRules = {
      ...rules,
      holidayReducingKinds: ['leave'],
      seniorityReducingKinds: ['leave', 'strike'],
    };
    const after = staffAbsenceCounts(school, 'permanent', absences, '2026-11-08', 32);
    // 61 days of leave: 32 × 61 / 365 ≈ 5 days of ferie.
    expect(after.holidayReductionDays).toBe(5);
    expect(after.seniorityReductionDays).toBe(62);
  });
});

describe('the rules of the school', () => {
  it('keeps illness out of the lists and the paid bands inside the comporto', () => {
    expect(checkStaffAbsenceRules(rules)).toEqual({ ok: true });
    expect(checkStaffAbsenceRules({ ...rules, withheldKinds: ['illness'] })).toEqual({
      ok: false,
      reason: 'illness_in_kinds',
    });
    expect(
      checkStaffAbsenceRules({
        ...rules,
        illness: {
          ...rules.illness,
          short_term: {
            windowMonths: 12,
            protectedDays: 10,
            payBands: [{ days: 30, percent: 50 }],
          },
        },
      }),
    ).toEqual({ ok: false, reason: 'bands_beyond_protection' });
  });
});

describe('the decree', () => {
  it('tells the pay of an illness and the deduction of its first days', () => {
    const absence = ill('2026-11-02', '2026-11-04');
    const effects = staffAbsenceEffects(rules, 'permanent', [absence], absence);
    expect(effects).toMatchObject({
      days: 3,
      pay: [{ percent: 100, days: 3 }],
      firstDaysWithheld: 3,
      illnessDaysInWindow: 3,
      protectedDays: 540,
    });
    const text = staffDecreeText({
      schoolName: 'Istituto di prova',
      applicantName: 'Maria Rossi',
      kind: 'illness',
      startsOn: absence.startsOn,
      endsOn: absence.endsOn,
      fromSlot: null,
      toSlot: null,
      minutes: null,
      requestSignature: '0000012/2026',
      requestDate: '2026-11-02',
      approvalSignature: null,
      preamble: rules.decreePreamble,
      effects,
      date: '2026-11-08',
    });
    const body = text.paragraphs.join('\n');
    expect(body).toContain('VISTA la comunicazione di Maria Rossi, prot. n. 0000012/2026');
    expect(body).toContain('VISTO il CCNL del comparto Istruzione e ricerca in vigore;');
    expect(body).toContain('assente per malattia dal 02/11/2026 al 04/11/2026');
    expect(body).toContain('Retribuzione: 3 giorni al 100%.');
    expect(body).toContain('art. 71, c. 1, del D.L. 112/2008');
  });

  it('cites the approval and the withheld day of a strike', () => {
    const strike: PastAbsence = { kind: 'strike', startsOn: '2026-11-10', endsOn: '2026-11-10' };
    const effects = staffAbsenceEffects(rules, null, [], strike);
    expect(effects.withheld).toBe(true);
    const holiday: PastAbsence = { kind: 'holiday', startsOn: '2026-12-21', endsOn: '2026-12-22' };
    const text = staffDecreeText({
      schoolName: 'Istituto di prova',
      applicantName: 'Maria Rossi',
      ...holiday,
      fromSlot: null,
      toSlot: null,
      minutes: null,
      requestSignature: '0000012/2026',
      requestDate: '2026-11-02',
      approvalSignature: '0000013/2026',
      preamble: [],
      effects: staffAbsenceEffects(rules, null, [], holiday),
      date: '2026-11-08',
    });
    expect(text.paragraphs).toContain('VISTO l’accoglimento della domanda, prot. n. 0000013/2026;');
    expect(text.paragraphs.join(' ')).not.toContain('trattiene');
  });

  it('keeps the kind out of the protocol subject', () => {
    expect(staffDecreeSubject('0000012/2026')).toBe(
      'Decreto di assenza relativo alla prot. n. 0000012/2026',
    );
  });
});
