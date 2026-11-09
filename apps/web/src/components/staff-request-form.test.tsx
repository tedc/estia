import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StaffRequestFormSheet, staffRequestFormTitle } from './staff-request-form';

const balance = {
  userId: 'usr_x',
  schoolYear: { from: '2026-09-01', to: '2027-08-31' },
  holidayDays: { allowed: 32, remaining: 30 },
  personalDays: { allowed: 3, remaining: 2 },
  shortPermitMinutes: { allowed: 1080, remaining: 960 },
  absences: {
    employmentGroup: 'permanent',
    illness: {
      window: { from: '2024-11-10', to: '2027-11-09' },
      days: 0,
      protectedDays: 540,
      remainingDays: 540,
      nextDayPercent: 100,
    },
    illnessDaysByPay: [],
    firstDaysWithheld: 0,
    unpaidDays: 0,
    holidayReductionDays: 0,
    seniorityReductionDays: 0,
  },
};

describe('StaffRequestFormSheet', () => {
  it('fills in the form of ferie: person, dates, balance, the signatures of both', () => {
    const html = renderToStaticMarkup(
      <StaffRequestFormSheet
        school="Istituto Galilei"
        form={{
          applicantName: 'Prof. Rossi',
          kind: 'holiday',
          startsOn: '2026-12-21',
          endsOn: '2026-12-23',
          reason: 'Vacanze',
          balance,
        }}
      />,
    );
    expect(html).toContain('lang="it"');
    expect(html).toContain('<h2>Domanda di ferie</h2>');
    expect(html).toContain('Prof. Rossi');
    expect(html).toContain('dal 21/12/2026 al 23/12/2026');
    expect(html).toContain('30 giorni di 32 nell’anno scolastico');
    expect(html).toContain('Firma del richiedente');
    expect(html).toContain('Firma di chi decide');
  });

  it('asks no reason for an illness and only takes notice of it', () => {
    const html = renderToStaticMarkup(
      <StaffRequestFormSheet
        school="Istituto Galilei"
        form={{
          applicantName: 'Prof. Rossi',
          kind: 'illness',
          startsOn: '2026-11-09',
          reason: 'x',
        }}
      />,
    );
    expect(html).toContain('Comunicazione di assenza per malattia');
    expect(html).not.toContain('<td>Motivo</td>');
    expect(html).toContain('Presa d’atto');
    expect(html).not.toContain('Firma di chi decide');
  });

  it('names the other kinds after their label', () => {
    expect(staffRequestFormTitle('short_permit')).toBe('Domanda di permesso breve (da recuperare)');
  });
});
