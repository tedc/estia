import { describe, expect, it } from 'vitest';
import {
  certificateRequestProblem,
  checkDeclarationText,
  checkStaffCertificatePolicy,
  DEFAULT_STAFF_CERTIFICATE_POLICY,
  fillDeclaration,
  type ServiceRow,
  servicePeriods,
  staffCertificateForm,
  staffCertificateSubject,
  weeklyHoursText,
} from './staff-certificates';
import { checkStaffRequest, issuedByOffice, needsApproval } from './staff-requests';

const row = (extra: Partial<ServiceRow> = {}): ServiceRow => ({
  validFrom: '2024-09-01',
  serviceEndOn: null,
  qualification: 'teacher',
  employmentKind: 'permanent',
  competitionClass: 'A-12',
  weeklyMinutes: 18 * 60,
  partTimePercent: 100,
  cancelled: false,
  recordedAt: '2024-09-01T08:00:00Z',
  ...extra,
});

describe('servicePeriods', () => {
  it('holds each row from its date to the day before the next one', () => {
    const periods = servicePeriods(
      [
        row({ employmentKind: 'fixed_term_june', serviceEndOn: '2025-06-30' }),
        row({ validFrom: '2025-09-01', recordedAt: '2025-09-01T08:00:00Z' }),
      ],
      '2026-11-08',
    );
    expect(periods).toEqual([
      expect.objectContaining({
        from: '2024-09-01',
        to: '2025-06-30',
        employmentKind: 'fixed_term_june',
      }),
      expect.objectContaining({ from: '2025-09-01', to: null, employmentKind: 'permanent' }),
    ]);
  });

  it('ends a row the day before the next even without an end of service', () => {
    const periods = servicePeriods(
      [row(), row({ validFrom: '2025-02-01', weeklyMinutes: 9 * 60, partTimePercent: 50 })],
      '2026-11-08',
    );
    expect(periods.map((p) => [p.from, p.to, p.partTimePercent])).toEqual([
      ['2024-09-01', '2025-01-31', 100],
      ['2025-02-01', null, 50],
    ]);
  });

  it('leaves out cancelled and future rows, and joins rows with the same terms', () => {
    const periods = servicePeriods(
      [
        row(),
        // A change of plesso only: the same terms, one period.
        row({ validFrom: '2025-01-10' }),
        row({ validFrom: '2025-03-01', qualification: 'other', cancelled: true }),
        row({ validFrom: '2027-09-01', qualification: 'dsga' }),
      ],
      '2026-11-08',
    );
    expect(periods).toHaveLength(1);
    expect(periods[0]).toMatchObject({ from: '2024-09-01', to: null, qualification: 'teacher' });
  });

  it('takes the later of two rows recorded for the same day', () => {
    const periods = servicePeriods(
      [
        row({ competitionClass: 'A-11', recordedAt: '2024-09-02T08:00:00Z' }),
        row({ competitionClass: 'A-12', recordedAt: '2024-09-01T08:00:00Z' }),
      ],
      '2026-11-08',
    );
    expect(periods.map((p) => p.competitionClass)).toEqual(['A-11']);
  });

  it('has no period without a legal position', () => {
    expect(servicePeriods([], '2026-11-08')).toEqual([]);
  });
});

describe('declarations', () => {
  const values = {
    name: 'Maria Rossi',
    qualification: 'docente',
    employment: 'a tempo indeterminato',
    competitionClass: null,
    serviceStart: '01/09/2024',
    weeklyHours: '18 ore',
    school: 'Liceo di prova',
    date: '08/11/2026',
  };

  it('fills the known placeholders and leaves a blank for an unknown value', () => {
    expect(fillDeclaration('{name}, classe {competitionClass}, {other}', values)).toBe(
      'Maria Rossi, classe ____, {other}',
    );
  });

  it('refuses an unknown placeholder in a text', () => {
    expect(checkDeclarationText('Si dichiara che {nome}')).toEqual({
      ok: false,
      reason: 'unknown_placeholder',
      placeholder: 'nome',
    });
    expect(checkDeclarationText('Si dichiara che {name}')).toEqual({ ok: true });
  });

  it('checks the school models: keys, placeholders, class of the titolario', () => {
    expect(checkStaffCertificatePolicy(DEFAULT_STAFF_CERTIFICATE_POLICY)).toEqual({ ok: true });
    const base = DEFAULT_STAFF_CERTIFICATE_POLICY;
    expect(
      checkStaffCertificatePolicy({
        ...base,
        templates: [
          ...base.templates,
          { key: 'libera', title: 'Copia', body: 'Si dichiara che {name}.' },
        ],
      }),
    ).toMatchObject({ ok: false, reason: 'template_key_repeated' });
    expect(
      checkStaffCertificatePolicy({
        ...base,
        templates: [{ key: 'Bad Key', title: 'x', body: '' }],
      }),
    ).toMatchObject({ ok: false, reason: 'template_key_invalid' });
    expect(
      checkStaffCertificatePolicy({
        ...base,
        templates: [{ key: 'ok', title: 'x', body: '{nome}' }],
      }),
    ).toMatchObject({ ok: false, reason: 'unknown_placeholder', detail: 'nome' });
    expect(checkStaffCertificatePolicy({ ...base, classCode: 'XX.9' })).toMatchObject({
      ok: false,
      reason: 'unknown_protocol_class',
    });
  });
});

describe('the form chosen by the school', () => {
  it('uses the default unless the office asks for the other one and the school allows it', () => {
    const policy = { defaultForm: 'digital' as const, otherFormAllowed: false };
    expect(staffCertificateForm(policy)).toEqual({ ok: true, form: 'digital' });
    expect(staffCertificateForm(policy, 'digital')).toEqual({ ok: true, form: 'digital' });
    expect(staffCertificateForm(policy, 'paper')).toEqual({
      ok: false,
      reason: 'form_not_allowed',
    });
    expect(staffCertificateForm({ ...policy, otherFormAllowed: true }, 'paper')).toEqual({
      ok: true,
      form: 'paper',
    });
    expect(staffCertificateForm({ defaultForm: 'paper', otherFormAllowed: false }, null)).toEqual({
      ok: true,
      form: 'paper',
    });
  });
});

describe('the request of a certificate at the desk', () => {
  it('is answered by the office, never becomes an absence, has no hours', () => {
    expect(issuedByOffice('certificate')).toBe(true);
    expect(issuedByOffice('holiday')).toBe(false);
    expect(needsApproval('certificate')).toBe(true);
    const draft = {
      kind: 'certificate' as const,
      startsOn: '2026-11-08',
      endsOn: '2026-11-08',
      fromSlot: null,
      toSlot: null,
      minutes: null,
    };
    expect(checkStaffRequest(draft, [], '2026-11-08')).toEqual({ ok: true });
    expect(checkStaffRequest({ ...draft, fromSlot: 1, toSlot: 2 }, [], '2026-11-08')).toEqual({
      ok: false,
      reason: 'slots_invalid',
    });
  });

  it('is answered once, for its applicant, while it waits', () => {
    const request = {
      kind: 'certificate',
      applicantId: 'usr_a',
      status: 'pending',
      cancelled: false,
    };
    expect(certificateRequestProblem(request, 'usr_a')).toBeNull();
    expect(certificateRequestProblem(request, 'usr_b')).toBe('other_person');
    expect(certificateRequestProblem({ ...request, kind: 'holiday' }, 'usr_a')).toBe(
      'not_a_certificate_request',
    );
    expect(certificateRequestProblem({ ...request, cancelled: true }, 'usr_a')).toBe(
      'request_withdrawn',
    );
    expect(certificateRequestProblem({ ...request, status: 'approved' }, 'usr_a')).toBe(
      'already_issued',
    );
  });
});

describe('words of the certificate', () => {
  it('never tells the content of a declaration in the protocol', () => {
    expect(staffCertificateSubject('service', 'Certificato di servizio')).toBe(
      'Certificato di servizio',
    );
    expect(staffCertificateSubject('declaration', 'Dichiarazione di servizio in corso')).toBe(
      'Dichiarazione: Dichiarazione di servizio in corso',
    );
  });

  it('prints the weekly hours', () => {
    expect(weeklyHoursText(1080)).toBe('18 ore');
    expect(weeklyHoursText(1110)).toBe('18 ore e 30 minuti');
    expect(weeklyHoursText(null)).toBeNull();
  });
});
