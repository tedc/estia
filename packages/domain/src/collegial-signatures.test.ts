import { describe, expect, it } from 'vitest';
import {
  attendanceSourceOf,
  boardSlots,
  checkAttendanceRecording,
  checkRegisterSignature,
  checkSelfAttendance,
  collegialSignaturePolicyOf,
  DEFAULT_COLLEGIAL_SIGNATURE_POLICY,
  minutesSlots,
  signaturesProgress,
} from './collegial-signatures';

const t1 = '2026-11-08T10:00:00.000Z';
const t2 = '2026-11-08T11:00:00.000Z';
const teachers = [
  { userId: 'usr_a', displayName: 'Anna Bianchi' },
  { userId: 'usr_b', displayName: 'Bruno Verdi' },
];

describe('collegial signature policy', () => {
  it('starts with both everywhere, teachers signing the tabellone', () => {
    expect(DEFAULT_COLLEGIAL_SIGNATURE_POLICY).toEqual({
      attendance: 'both',
      minutes: 'both',
      board: 'both',
      boardTeachersSign: true,
    });
  });

  it('reads a value the register no longer knows as both', () => {
    expect(
      collegialSignaturePolicyOf({
        attendance: 'register',
        minutes: 'fax',
        board: 'paper',
        boardTeachersSign: false,
      }),
    ).toEqual({
      attendance: 'register',
      minutes: 'both',
      board: 'paper',
      boardTeachersSign: false,
    });
  });
});

describe('signaturesProgress', () => {
  it('the minutes are signed in the register when chair and secretary have signed', () => {
    const slots = minutesSlots();
    const one = signaturesProgress(slots, [{ userId: 'usr_p', role: 'chair', signedAt: t1 }], null);
    expect(one).toMatchObject({
      where: null,
      signed: 1,
      of: 2,
      askInRegister: true,
      signOnPaper: true,
    });
    const both = signaturesProgress(
      slots,
      [
        { userId: 'usr_p', role: 'chair', signedAt: t1 },
        { userId: 'usr_s', role: 'secretary', signedAt: t2 },
      ],
      null,
    );
    expect(both).toMatchObject({ where: 'register', at: t2, signed: 2, signOnPaper: false });
  });

  it('a standing paper record signs the act where the school takes paper', () => {
    expect(signaturesProgress(minutesSlots(), [], t1, 'both')).toMatchObject({
      where: 'paper',
      at: t1,
    });
    expect(signaturesProgress(minutesSlots(), [], t1, 'register')).toMatchObject({
      where: null,
      askInRegister: true,
      signOnPaper: false,
    });
  });

  it('the tabellone wants every teacher, unless the school asks only chair and secretary', () => {
    const given = [
      { userId: 'usr_a', role: 'chair' as const, signedAt: t1 },
      { userId: 'usr_b', role: 'secretary' as const, signedAt: t2 },
    ];
    // The chair and the secretary are teachers of the council: their signature counts for them.
    expect(signaturesProgress(boardSlots(teachers, true), given, null)).toMatchObject({
      where: 'register',
      signed: 4,
      of: 4,
    });
    const third = [...teachers, { userId: 'usr_c', displayName: 'Carla Neri' }];
    expect(signaturesProgress(boardSlots(third, true), given, null)).toMatchObject({
      where: null,
      signed: 4,
      of: 5,
    });
    expect(signaturesProgress(boardSlots(third, false), given, null)).toMatchObject({
      where: 'register',
      of: 2,
    });
  });
});

describe('checkRegisterSignature', () => {
  const base = { channel: 'both' as const, role: 'secretary' as const, userId: 'usr_s', given: [] };

  it('refuses where the school uses only paper', () => {
    expect(checkRegisterSignature({ ...base, channel: 'paper' })).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
  });

  it('passes the flow’s own refusal', () => {
    expect(checkRegisterSignature({ ...base, refusal: 'scrutiny_open' })).toEqual({
      ok: false,
      reason: 'scrutiny_open',
    });
  });

  it('refuses a teacher where the school has only chair and secretary sign the tabellone', () => {
    const teacher = { ...base, role: 'teacher' as const };
    expect(checkRegisterSignature({ ...teacher, teachersSign: false })).toEqual({
      ok: false,
      reason: 'teachers_do_not_sign',
    });
    expect(checkRegisterSignature({ ...teacher, teachersSign: true })).toEqual({ ok: true });
    expect(checkRegisterSignature({ ...base, teachersSign: false })).toEqual({ ok: true });
  });

  it('one signature per person, one per role for chair and secretary', () => {
    const given = [{ userId: 'usr_p', role: 'chair' as const, signedAt: t1 }];
    expect(checkRegisterSignature({ ...base, given, userId: 'usr_p' })).toEqual({
      ok: false,
      reason: 'already_signed',
    });
    expect(checkRegisterSignature({ ...base, given, role: 'chair' })).toEqual({
      ok: false,
      reason: 'role_taken',
    });
    expect(checkRegisterSignature({ ...base, given })).toEqual({ ok: true });
    expect(checkRegisterSignature({ ...base, given, role: 'teacher' })).toEqual({ ok: true });
  });
});

describe('attendance', () => {
  const base = {
    channel: 'both' as const,
    cancelled: false,
    minutesClosed: false,
    today: '2026-11-08',
    meetingDay: '2026-11-08',
    recorded: false,
  };

  it('a member marks present on the day of the meeting, once', () => {
    expect(checkSelfAttendance(base)).toEqual({ ok: true });
    expect(checkSelfAttendance({ ...base, channel: 'paper' })).toMatchObject({
      reason: 'register_not_used',
    });
    expect(checkSelfAttendance({ ...base, today: '2026-11-07' })).toMatchObject({
      reason: 'not_meeting_day',
    });
    expect(checkSelfAttendance({ ...base, recorded: true })).toMatchObject({
      reason: 'already_recorded',
    });
    expect(checkSelfAttendance({ ...base, minutesClosed: true })).toMatchObject({
      reason: 'minutes_approved',
    });
    expect(checkSelfAttendance({ ...base, cancelled: true })).toMatchObject({
      reason: 'meeting_cancelled',
    });
  });

  it('the secretary records from the sheet only with paper, directly only with the register', () => {
    expect(checkAttendanceRecording('both', true)).toEqual({ ok: true, source: 'sheet' });
    expect(checkAttendanceRecording('both', false)).toEqual({ ok: true, source: 'register' });
    expect(checkAttendanceRecording('register', true)).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkAttendanceRecording('paper', false)).toEqual({
      ok: false,
      reason: 'register_not_used',
    });
  });

  it('reads an unknown source as the register', () => {
    expect(attendanceSourceOf(null)).toBeNull();
    expect(attendanceSourceOf('sheet')).toBe('sheet');
    expect(attendanceSourceOf('fax')).toBe('register');
  });
});
