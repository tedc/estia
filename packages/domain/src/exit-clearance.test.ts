import { describe, expect, it } from 'vitest';
import {
  awayAtClassExit,
  checkIndividualExit,
  exitClearance,
  exitWithoutVistoOf,
  familyExitCovers,
} from './exit-clearance';

const DAY = '2026-11-24';
const minor = { birthDate: '2011-03-10', day: DAY, receipts: [], paperVisto: null };
const base = { ...minor, familyRequest: false };

describe('exitClearance', () => {
  it('lets a student of age leave, from the eighteenth birthday', () => {
    expect(exitClearance({ ...base, birthDate: '2008-11-24' })).toEqual({
      status: 'may_leave',
      reason: 'adult',
    });
    expect(exitClearance({ ...base, birthDate: '2008-11-25' }).status).toBe('must_stay');
  });

  it('keeps a minor without the visto at school', () => {
    expect(exitClearance(base)).toEqual({ status: 'must_stay', reason: 'no_visto' });
  });

  it('counts the earliest visto in the register of a guardian who may act', () => {
    const result = exitClearance({
      ...base,
      receipts: [
        { guardianId: 'usr_b', mayAct: true, readAt: '2026-11-24T08:30:00.000Z' },
        { guardianId: 'usr_a', mayAct: true, readAt: '2026-11-24T08:10:00.000Z' },
        { guardianId: 'usr_c', mayAct: true, readAt: null },
      ],
    });
    expect(result).toEqual({
      status: 'may_leave',
      reason: 'family_visto',
      guardianId: 'usr_a',
      at: '2026-11-24T08:10:00.000Z',
    });
  });

  it('never counts a guardian excluded by a court', () => {
    const receipts = [{ guardianId: 'usr_x', mayAct: false, readAt: '2026-11-24T08:00:00.000Z' }];
    expect(exitClearance({ ...base, receipts }).status).toBe('must_stay');
  });

  it('counts the visto on the diary only where the school takes paper', () => {
    const paperVisto = { recordedAt: '2026-11-24T09:00:00.000Z' };
    expect(exitClearance({ ...base, paperVisto })).toEqual({
      status: 'may_leave',
      reason: 'family_visto_on_paper',
      at: paperVisto.recordedAt,
    });
    expect(
      exitClearance({ ...base, paperVisto }, { requireVisto: true, vistoChannel: 'register' })
        .status,
    ).toBe('must_stay');
  });

  it('keeps a visto in the register even when the school takes only paper, and prefers it', () => {
    const result = exitClearance(
      {
        ...base,
        receipts: [{ guardianId: 'usr_a', mayAct: true, readAt: '2026-11-24T08:00:00.000Z' }],
        paperVisto: { recordedAt: '2026-11-24T09:00:00.000Z' },
      },
      { requireVisto: true, vistoChannel: 'paper' },
    );
    expect(result.reason).toBe('family_visto');
  });

  it('lets a minor leave when the family asked the exit that day', () => {
    expect(exitClearance({ ...base, familyRequest: true })).toEqual({
      status: 'may_leave',
      reason: 'family_request',
    });
  });

  it('lets every minor leave when the school does not ask the visto', () => {
    expect(exitClearance(base, { requireVisto: false, vistoChannel: 'both' }).reason).toBe(
      'not_required',
    );
  });
});

describe('familyExitCovers', () => {
  it('covers the class exit only at that time or earlier', () => {
    expect(familyExitCovers('11:00', '11:00:00')).toBe(true);
    expect(familyExitCovers('10:30:00', '11:00')).toBe(true);
    expect(familyExitCovers('12:00', '11:00')).toBe(false);
  });
});

describe('checkIndividualExit', () => {
  const stay = { status: 'must_stay', reason: 'no_visto' } as const;
  const input = {
    clearance: stay,
    byFamily: false,
    exitClock: '11:05',
    classExitClock: '11:00',
    withoutVisto: 'refuse' as const,
  };

  it('refuses the exit of a minor without clearance with the class', () => {
    expect(checkIndividualExit(input)).toEqual({ ok: false, reason: 'exit_clearance_missing' });
    expect(checkIndividualExit({ ...input, exitClock: null }).ok).toBe(false);
  });

  it('only warns when the school chose so', () => {
    expect(checkIndividualExit({ ...input, withoutVisto: 'warn' })).toEqual({
      ok: true,
      warning: 'exit_clearance_missing',
    });
  });

  it('lets an exit before the class leaves, by the family, or with clearance', () => {
    expect(checkIndividualExit({ ...input, exitClock: '10:00' })).toEqual({ ok: true });
    expect(checkIndividualExit({ ...input, byFamily: true })).toEqual({ ok: true });
    expect(
      checkIndividualExit({ ...input, clearance: { status: 'may_leave', reason: 'adult' } }),
    ).toEqual({ ok: true });
  });

  it('reads an unknown stored choice as refuse', () => {
    expect(exitWithoutVistoOf('warn')).toBe('warn');
    expect(exitWithoutVistoOf('chissà')).toBe('refuse');
  });
});

describe('awayAtClassExit', () => {
  it('knows who is not at school when the class leaves: absent, or already gone', () => {
    expect(awayAtClassExit([])).toBeNull();
    expect(awayAtClassExit([{ kind: 'late_entry' }, { kind: 'hourly_absence' }])).toBeNull();
    expect(awayAtClassExit([{ kind: 'absence' }])).toBe('absent');
    expect(awayAtClassExit([{ kind: 'early_exit' }])).toBe('left');
    expect(awayAtClassExit([{ kind: 'early_exit' }, { kind: 'absence' }])).toBe('absent');
  });
});
