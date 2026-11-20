import { describe, expect, it } from 'vitest';
import {
  checkMadAnswer,
  checkMadDraft,
  checkMadLimits,
  checkMadPolicy,
  DEFAULT_MAD_LIMITS,
  DEFAULT_MAD_POLICY,
  type MadDraft,
  type MadFacts,
  madConvocationState,
  madCurriculumMaxBytes,
  madDueForErasure,
  madLimitHit,
  madProtocolSubject,
  madResponseDeadline,
  madRetainUntil,
  madState,
  normalizeMadPost,
  orderMad,
} from './mad';

const open = { ...DEFAULT_MAD_POLICY, open: true };
const draft: MadDraft = {
  familyName: ' Bianchi ',
  givenName: 'Anna',
  taxCode: 'bncnna90a41h501x',
  birthDate: '1990-01-01',
  email: 'Anna.Bianchi@Example.org',
  phone: '',
  posts: ['a12', 'A 12', 'adss'],
  qualifications: 'Laurea magistrale in Lettere',
  declarationAccepted: true,
  privacyAccepted: true,
};

describe('normalizeMadPost', () => {
  it('reads codes as the graduatorie do', () => {
    expect(normalizeMadPost('a12')).toBe('A-12');
    expect(normalizeMadPost('A 012')).toBe('A-012');
    expect(normalizeMadPost(' cs ')).toBe('CS');
    expect(normalizeMadPost('B-15')).toBe('B-15');
    expect(normalizeMadPost('')).toBeNull();
    expect(normalizeMadPost('a/12')).toBeNull();
  });
});

describe('checkMadDraft', () => {
  it('cleans an offer the school takes', () => {
    const check = checkMadDraft(draft, open);
    expect(check).toEqual({
      ok: true,
      value: {
        familyName: 'Bianchi',
        givenName: 'Anna',
        taxCode: 'BNCNNA90A41H501X',
        email: 'anna.bianchi@example.org',
        phone: null,
        birthDate: '1990-01-01',
        posts: ['A-12', 'ADSS'],
      },
    });
  });

  it('is closed until the school opens it', () => {
    expect(DEFAULT_MAD_POLICY.open).toBe(false);
    expect(checkMadDraft(draft, DEFAULT_MAD_POLICY)).toEqual({ ok: false, reason: 'mad_closed' });
  });

  it('refuses what a robot fills and what is missing', () => {
    const r = (d: Partial<MadDraft>, p = open) => {
      const c = checkMadDraft({ ...draft, ...d }, p);
      return c.ok ? 'ok' : c.reason;
    };
    expect(r({ honeypot: 'http://spam' })).toBe('looks_automated');
    expect(r({ familyName: ' ' })).toBe('name_missing');
    expect(r({ taxCode: 'XYZ' })).toBe('tax_code_invalid');
    expect(r({ email: 'anna' })).toBe('email_invalid');
    expect(r({ posts: [] })).toBe('posts_missing');
    expect(r({ posts: ['a/1'] })).toBe('post_invalid');
    expect(r({ qualifications: '' })).toBe('qualifications_missing');
    expect(r({ declarationAccepted: false })).toBe('declaration_required');
    expect(r({ privacyAccepted: false })).toBe('privacy_required');
    expect(r({ phone: 'abc' })).toBe('phone_invalid');
  });

  it('asks for phone and birth date as the school decides', () => {
    const c = (d: Partial<MadDraft>, p: Partial<typeof open>) => {
      const x = checkMadDraft({ ...draft, ...d }, { ...open, ...p });
      return x.ok ? 'ok' : x.reason;
    };
    expect(c({}, { phoneRequired: true })).toBe('phone_required');
    expect(c({ phone: '+39 333 1234567' }, { phoneRequired: true })).toBe('ok');
    expect(c({ birthDate: null }, { birthDateRequired: true })).toBe('birth_date_required');
    expect(c({ birthDate: null }, { birthDateRequired: false })).toBe('ok');
  });
});

describe('madRetainUntil', () => {
  it('counts the school’s months, at the end of a shorter month', () => {
    expect(madRetainUntil('2026-11-08', 12)).toBe('2027-11-08');
    expect(madRetainUntil('2026-08-31', 6)).toBe('2027-02-28');
    expect(madRetainUntil('2026-01-15', 24)).toBe('2028-01-15');
  });
});

describe('madState and madDueForErasure', () => {
  const now = new Date('2026-11-08T10:00:00Z');
  const base: MadFacts = {
    confirmedAt: null,
    confirmBy: new Date('2026-11-09T10:00:00Z'),
    retainUntil: null,
    supersededAt: null,
    erasedAt: null,
    cancelledAt: null,
  };
  it('follows an offer from the form to the erasure', () => {
    expect(madState(base, now, '2026-11-08')).toBe('unconfirmed');
    expect(madDueForErasure(base, now, '2026-11-08')).toBe(false);
    const lapsed = { ...base, confirmBy: new Date('2026-11-07T10:00:00Z') };
    expect(madState(lapsed, now, '2026-11-08')).toBe('lapsed');
    expect(madDueForErasure(lapsed, now, '2026-11-08')).toBe(true);
    const active = { ...base, confirmedAt: now, retainUntil: '2027-11-08' };
    expect(madState(active, now, '2026-11-08')).toBe('active');
    expect(madState({ ...active, supersededAt: now }, now, '2026-11-08')).toBe('superseded');
    expect(madState(active, now, '2027-11-09')).toBe('expired');
    expect(madDueForErasure(active, now, '2027-11-08')).toBe(false);
    expect(madDueForErasure(active, now, '2027-11-09')).toBe(true);
    expect(madState({ ...active, cancelledAt: now }, now, '2026-11-08')).toBe('cancelled');
    expect(madState({ ...active, erasedAt: now }, now, '2026-11-08')).toBe('erased');
    expect(madDueForErasure({ ...active, erasedAt: now }, now, '2030-01-01')).toBe(false);
  });
});

describe('orderMad', () => {
  const rows = [
    {
      id: 'b',
      familyName: 'Verdi',
      givenName: 'Luca',
      createdAt: new Date(1),
      confirmedAt: new Date(10),
    },
    {
      id: 'a',
      familyName: 'Bianchi',
      givenName: 'Anna',
      createdAt: new Date(2),
      confirmedAt: new Date(20),
    },
  ];
  it('in the order of arrival or by surname, as the school chooses', () => {
    expect(orderMad(rows, 'received').map((r) => r.id)).toEqual(['b', 'a']);
    expect(orderMad(rows, 'family_name').map((r) => r.id)).toEqual(['a', 'b']);
  });
});

describe('convocations of offers', () => {
  const now = new Date('2026-11-08T10:00:00Z');
  it('the deadline is the school’s hours', () => {
    expect(madResponseDeadline(now, 24).toISOString()).toBe('2026-11-09T10:00:00.000Z');
  });
  it('an answer once, never on a withdrawn convocation', () => {
    const c = { answer: null, respondBy: madResponseDeadline(now, 24), cancelledAt: null };
    expect(madConvocationState(c, now)).toBe('pending');
    expect(madConvocationState(c, new Date('2026-11-10T00:00:00Z'))).toBe('expired');
    expect(checkMadAnswer(c)).toEqual({ ok: true });
    expect(checkMadAnswer({ ...c, answer: 'accepted' })).toEqual({
      ok: false,
      reason: 'already_answered',
    });
    expect(madConvocationState({ ...c, cancelledAt: now }, now)).toBe('withdrawn');
    expect(checkMadAnswer({ ...c, cancelledAt: now })).toEqual({
      ok: false,
      reason: 'convocation_withdrawn',
    });
  });
});

describe('policy and protocol', () => {
  it('checks the school’s numbers', () => {
    expect(checkMadPolicy(DEFAULT_MAD_POLICY)).toEqual({ ok: true });
    expect(checkMadPolicy({ ...DEFAULT_MAD_POLICY, retentionMonths: 0 })).toEqual({
      ok: false,
      reason: 'retention_out_of_range',
    });
    expect(checkMadPolicy({ ...DEFAULT_MAD_POLICY, confirmHours: 0 })).toEqual({
      ok: false,
      reason: 'hours_out_of_range',
    });
  });
  it('the protocol subject says what is offered, nothing personal', () => {
    expect(madProtocolSubject(['A-12', 'ADSS'])).toBe('Messa a disposizione per A-12, ADSS');
  });
});

describe('daily caps of the public form (SEC-12)', () => {
  const limits = { ...DEFAULT_MAD_LIMITS, dailySubmissions: 2, dailyUploadKb: 100 };
  const usage = { submissions: 1, uploadBytes: 60 * 1024, protocolEntries: 0 };

  it('the next step fits until the school’s cap, then names the cap', () => {
    expect(madLimitHit(usage, limits, { kind: 'submission' })).toBeNull();
    expect(madLimitHit({ ...usage, submissions: 2 }, limits, { kind: 'submission' })).toBe(
      'submissions',
    );
    expect(madLimitHit(usage, limits, { kind: 'upload', bytes: 40 * 1024 })).toBeNull();
    expect(madLimitHit(usage, limits, { kind: 'upload', bytes: 40 * 1024 + 1 })).toBe(
      'upload_bytes',
    );
    expect(
      madLimitHit({ ...usage, protocolEntries: 100 }, DEFAULT_MAD_LIMITS, {
        kind: 'confirmation',
      }),
    ).toBe('protocol_entries');
  });

  it('a curriculum is never above the register’s cap for every file', () => {
    expect(madCurriculumMaxBytes(DEFAULT_MAD_LIMITS, 10 * 1024 * 1024)).toBe(5 * 1024 * 1024);
    expect(madCurriculumMaxBytes(DEFAULT_MAD_LIMITS, 64 * 1024)).toBe(64 * 1024);
  });

  it('the school chooses within ranges', () => {
    expect(checkMadLimits(DEFAULT_MAD_LIMITS)).toEqual({ ok: true });
    expect(checkMadLimits({ ...DEFAULT_MAD_LIMITS, dailySubmissions: 0 })).toEqual({
      ok: false,
      reason: 'limit_out_of_range',
      field: 'dailySubmissions',
    });
    expect(checkMadLimits({ ...DEFAULT_MAD_LIMITS, curriculumMaxKb: 1.5 }).ok).toBe(false);
  });
});
