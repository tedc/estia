import { describe, expect, it } from 'vitest';
import {
  absenceKindOf,
  checkStaffDeciderPolicy,
  checkStaffRequest,
  DEFAULT_STAFF_DECIDER_POLICY,
  DEFAULT_STAFF_LEAVE_RULES,
  leaveBalance,
  needsApproval,
  personalLeaveRules,
  type StaffRequestDraft,
  schoolYearBounds,
  staffDecisionSubject,
  staffRequestDecider,
  staffRequestNotifiedRoles,
  staffRequestSubject,
  workingDaysIn,
} from './staff-requests';

const draft = (extra: Partial<StaffRequestDraft> = {}): StaffRequestDraft => ({
  kind: 'holiday',
  startsOn: '2026-11-05',
  endsOn: '2026-11-06',
  fromSlot: null,
  toSlot: null,
  minutes: null,
  ...extra,
});
const TODAY = '2026-10-21';

describe('staffRequestDecider', () => {
  const policy = DEFAULT_STAFF_DECIDER_POLICY;

  it('by default sends teachers and the DSGA to the principal, the ATA personnel to the DSGA', () => {
    expect(staffRequestDecider(['teacher'], policy)).toBe('principal');
    expect(staffRequestDecider(['vice_principal', 'teacher'], policy)).toBe('principal');
    expect(staffRequestDecider(['school_assistant'], policy)).toBe('dsga');
    expect(staffRequestDecider(['admin_assistant_staff', 'guardian'], policy)).toBe('dsga');
    expect(staffRequestDecider(['dsga'], policy)).toBe('principal');
    expect(staffRequestDecider(['principal'], policy)).toBeNull();
  });

  it('sends the ATA personnel to the principal when the school chooses so', () => {
    const principal = { ...policy, ata: 'principal' as const };
    expect(staffRequestDecider(['school_assistant'], principal)).toBe('principal');
    expect(staffRequestDecider(['secretary'], principal)).toBe('principal');
    expect(staffRequestDecider(['teacher'], principal)).toBe('principal');
    expect(staffRequestDecider(['dsga'], principal)).toBe('principal');
  });

  it('passes through the DSGA only the ATA roles the school lists', () => {
    const some = { ...policy, dsgaRoles: ['school_assistant'] as const };
    expect(staffRequestDecider(['school_assistant'], some)).toBe('dsga');
    expect(staffRequestDecider(['secretary'], some)).toBe('principal');
    expect(staffRequestDecider(['secretary', 'school_assistant'], some)).toBe('dsga');
    expect(staffRequestDecider(['technical_assistant'], { ...policy, dsgaRoles: [] })).toBe(
      'principal',
    );
  });

  it('sends the teachers to the vicario on delegation, never the vicario his own', () => {
    const deputy = { ...policy, teachers: 'deputy' as const };
    expect(staffRequestDecider(['teacher'], deputy)).toBe('vice_principal');
    expect(staffRequestDecider(['class_coordinator', 'teacher'], deputy)).toBe('vice_principal');
    expect(staffRequestDecider(['vice_principal', 'teacher'], deputy)).toBe('principal');
    expect(staffRequestDecider(['school_assistant'], deputy)).toBe('dsga');
    expect(staffRequestDecider(['dsga'], deputy)).toBe('principal');
    expect(staffRequestDecider(['principal'], deputy)).toBeNull();
  });
});

describe('checkStaffDeciderPolicy', () => {
  it('accepts only ATA roles through the DSGA', () => {
    expect(checkStaffDeciderPolicy(DEFAULT_STAFF_DECIDER_POLICY)).toEqual({ ok: true });
    expect(
      checkStaffDeciderPolicy({ ...DEFAULT_STAFF_DECIDER_POLICY, dsgaRoles: ['teacher'] }),
    ).toEqual({ ok: false, reason: 'not_an_ata_role' });
  });
});

describe('staffRequestNotifiedRoles', () => {
  it('tells who may decide: the DSGA, the principal, the vicario', () => {
    const policy = DEFAULT_STAFF_DECIDER_POLICY;
    expect(staffRequestNotifiedRoles('dsga', policy)).toEqual(['dsga']);
    expect(staffRequestNotifiedRoles('principal', policy)).toEqual(['principal']);
    expect(staffRequestNotifiedRoles('vice_principal', policy)).toEqual(['vice_principal']);
  });

  it('tells the principal of the delegated requests only if the school wants it', () => {
    expect(
      staffRequestNotifiedRoles('vice_principal', {
        ...DEFAULT_STAFF_DECIDER_POLICY,
        principalToldOfDelegated: true,
      }),
    ).toEqual(['vice_principal', 'principal']);
  });
});

describe('needsApproval and absenceKindOf', () => {
  it('records illness and strikes at once, maps each request to an absence kind', () => {
    expect(needsApproval('illness')).toBe(false);
    expect(needsApproval('strike')).toBe(false);
    expect(needsApproval('holiday')).toBe(true);
    expect(absenceKindOf('holiday')).toBe('leave');
    expect(absenceKindOf('short_permit')).toBe('short_permit');
    expect(absenceKindOf('union_permit')).toBe('union');
    expect(absenceKindOf('law_104_permit')).toBe('other');
    expect(absenceKindOf('illness')).toBe('illness');
  });
});

describe('checkStaffRequest', () => {
  it('checks dates, hours, minutes and notice', () => {
    expect(checkStaffRequest(draft(), [], TODAY)).toEqual({ ok: true });
    expect(checkStaffRequest(draft({ endsOn: '2026-11-01' }), [], TODAY)).toMatchObject({
      reason: 'dates_out_of_order',
    });
    expect(checkStaffRequest(draft({ fromSlot: 2, toSlot: 3 }), [], TODAY)).toMatchObject({
      reason: 'slots_invalid',
    });
    const short = draft({ kind: 'short_permit', endsOn: '2026-11-05', fromSlot: 2, toSlot: 3 });
    expect(checkStaffRequest({ ...short, fromSlot: null, toSlot: null }, [], TODAY)).toMatchObject({
      reason: 'slots_required',
    });
    expect(checkStaffRequest(short, [], TODAY)).toMatchObject({ reason: 'minutes_required' });
    expect(checkStaffRequest(draft({ minutes: 60 }), [], TODAY)).toMatchObject({
      reason: 'minutes_not_allowed',
    });
    expect(checkStaffRequest({ ...short, minutes: 150 }, [], TODAY)).toMatchObject({
      reason: 'short_permit_too_long',
    });
    expect(checkStaffRequest(draft({ startsOn: '2026-10-20' }), [], TODAY)).toMatchObject({
      reason: 'notice_too_short',
    });
    expect(
      checkStaffRequest(draft(), [], TODAY, { ...DEFAULT_STAFF_LEAVE_RULES, noticeDays: 30 }),
    ).toMatchObject({ reason: 'notice_too_short' });
    // An illness notice may concern today or the days before.
    expect(
      checkStaffRequest(draft({ kind: 'illness', startsOn: '2026-10-19' }), [], TODAY),
    ).toEqual({ ok: true });
  });

  it('counts the standing requests of the school year and of the month', () => {
    const holidays = [
      { kind: 'holiday' as const, startsOn: '2026-12-01', endsOn: '2027-01-05', minutes: null },
    ];
    expect(workingDaysIn('2026-12-01', '2027-01-05', '2026-09-01', '2027-08-31')).toBe(31);
    expect(checkStaffRequest(draft(), holidays, TODAY)).toMatchObject({
      reason: 'holiday_days_exceeded',
    });
    expect(checkStaffRequest(draft({ endsOn: '2026-11-05' }), holidays, TODAY)).toEqual({
      ok: true,
    });
    const personal = [
      {
        kind: 'personal_permit' as const,
        startsOn: '2026-10-26',
        endsOn: '2026-10-27',
        minutes: null,
      },
    ];
    expect(checkStaffRequest(draft({ kind: 'personal_permit' }), personal, TODAY)).toMatchObject({
      reason: 'personal_days_exceeded',
    });
    const law104 = [
      {
        kind: 'law_104_permit' as const,
        startsOn: '2026-11-02',
        endsOn: '2026-11-03',
        minutes: null,
      },
    ];
    expect(checkStaffRequest(draft({ kind: 'law_104_permit' }), law104, TODAY)).toMatchObject({
      reason: 'law_104_days_exceeded',
    });
    expect(
      checkStaffRequest(
        draft({ kind: 'law_104_permit', startsOn: '2026-11-30', endsOn: '2026-12-01' }),
        law104,
        TODAY,
      ),
    ).toEqual({ ok: true });
    const shorts = [
      {
        kind: 'short_permit' as const,
        startsOn: '2026-10-22',
        endsOn: '2026-10-22',
        minutes: 1000,
      },
    ];
    expect(
      checkStaffRequest(
        draft({ kind: 'short_permit', endsOn: '2026-11-05', fromSlot: 1, toSlot: 2, minutes: 100 }),
        shorts,
        TODAY,
      ),
    ).toMatchObject({ reason: 'short_permit_minutes_exceeded' });
  });

  it('knows the school year of a date', () => {
    expect(schoolYearBounds('2027-03-01')).toEqual({ from: '2026-09-01', to: '2027-08-31' });
    expect(schoolYearBounds('2026-09-01')).toEqual({ from: '2026-09-01', to: '2027-08-31' });
  });
});

describe('protocol subjects', () => {
  it('keeps health and strikes out of the subject', () => {
    expect(staffRequestSubject('holiday', '2026-11-05', '2026-11-06')).toBe(
      'Istanza del personale dal 05/11/2026 al 06/11/2026',
    );
    expect(staffRequestSubject('illness', '2026-11-05', '2026-11-05')).toBe(
      'Istanza del personale del 05/11/2026',
    );
    expect(staffRequestSubject('law_104_permit', '2026-11-05', '2026-11-05')).toBe(
      'Istanza del personale del 05/11/2026',
    );
    expect(staffDecisionSubject(false, '0000012/2026')).toBe(
      'Rigetto della domanda prot. n. 0000012/2026',
    );
  });
});

describe('personal limits and balance', () => {
  const contract = { serviceStartOn: '2025-09-01', weeklyMinutes: 12 * 60, partTimeRatio: 0.5 };
  it('gives 30 days in the first three years, in proportion to part time, and the weekly hours', () => {
    const rules = personalLeaveRules(DEFAULT_STAFF_LEAVE_RULES, contract, '2026-11-02');
    expect(rules.holidayDaysPerYear).toBe(15);
    expect(rules.shortPermitMinutesPerYear).toBe(720);
    const senior = personalLeaveRules(
      DEFAULT_STAFF_LEAVE_RULES,
      { serviceStartOn: '2015-09-01', weeklyMinutes: null, partTimeRatio: 1 },
      '2026-11-02',
    );
    expect(senior.holidayDaysPerYear).toBe(32);
  });

  it('subtracts what is taken, and a request beyond the balance is refused', () => {
    const rules = personalLeaveRules(DEFAULT_STAFF_LEAVE_RULES, contract, '2026-11-02');
    const earlier = [
      { kind: 'holiday' as const, startsOn: '2026-12-21', endsOn: '2027-01-01', minutes: null },
    ];
    const balance = leaveBalance(rules, earlier, '2026-11-02');
    expect(balance.holidayDays).toBe(15 - 11);
    expect(
      checkStaffRequest(
        {
          kind: 'holiday',
          startsOn: '2027-07-01',
          endsOn: '2027-07-09',
          fromSlot: null,
          toSlot: null,
          minutes: null,
        },
        earlier,
        '2026-11-02',
        rules,
      ),
    ).toEqual({ ok: false, reason: 'holiday_days_exceeded' });
  });
});

describe('ferie of a teacher on lesson days', () => {
  // Ten lesson days, Monday to Friday, in November 2026.
  const lessonDays = [
    '2026-11-02',
    '2026-11-03',
    '2026-11-04',
    '2026-11-05',
    '2026-11-06',
    '2026-11-09',
    '2026-11-10',
    '2026-11-11',
    '2026-11-12',
    '2026-11-13',
  ];
  const holiday = (startsOn: string, endsOn: string) => ({
    kind: 'holiday' as const,
    startsOn,
    endsOn,
    fromSlot: null,
    toSlot: null,
    minutes: null,
  });

  it('allows six lesson days of ferie in the year, counting the earlier ones (art. 13, c. 9)', () => {
    const earlier = [{ ...holiday('2026-11-02', '2026-11-05'), minutes: null }];
    expect(
      checkStaffRequest(
        holiday('2026-11-09', '2026-11-10'),
        earlier,
        '2026-10-21',
        undefined,
        lessonDays,
      ),
    ).toEqual({ ok: true });
    expect(
      checkStaffRequest(
        holiday('2026-11-09', '2026-11-11'),
        earlier,
        '2026-10-21',
        undefined,
        lessonDays,
      ),
    ).toEqual({ ok: false, reason: 'holiday_lesson_days_exceeded' });
  });

  it('does not count days without lessons, nor limit the ATA personnel', () => {
    expect(
      checkStaffRequest(
        holiday('2026-11-14', '2026-11-30'),
        [],
        '2026-10-21',
        undefined,
        lessonDays,
      ),
    ).toEqual({ ok: true });
    expect(checkStaffRequest(holiday('2026-11-02', '2026-11-13'), [], '2026-10-21')).toEqual({
      ok: true,
    });
  });
});
