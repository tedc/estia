import { describe, expect, it } from 'vitest';
import {
  adhesionsByChannel,
  checkPaperAdhesion,
  checkPaperRead,
  checkRegisterAdhesion,
  checkRegisterRead,
  circularSheetLayout,
  DEFAULT_CIRCULAR_PAPER_POLICY,
  readCounts,
  readProgress,
  toRemind,
} from './circular-paper';

const at = '2026-11-08T08:00:00.000Z';
const fresh = { circular: true, withdrawn: false, readInRegister: false, marked: false };

describe('presa visione of a circular, register or paper', () => {
  it('starts with both, as the register worked before', () => {
    expect(DEFAULT_CIRCULAR_PAPER_POLICY).toEqual({ acknowledgement: 'both', adhesion: 'both' });
  });

  it('counts the sheet where the school takes paper; the register wins', () => {
    expect(readProgress({ readAt: null, paperAt: at }, 'both')).toMatchObject({
      where: 'paper',
      askInRegister: false,
    });
    expect(readProgress({ readAt: null, paperAt: at }, 'register').where).toBeNull();
    expect(readProgress({ readAt: at, paperAt: at }, 'paper').where).toBe('register');
    // With paper only the register does not ask the recipient.
    expect(readProgress({ readAt: null, paperAt: null }, 'paper')).toMatchObject({
      askInRegister: false,
      signOnPaper: true,
    });
    // A plain communication stays in the register, whatever the school chose for circulars.
    expect(readProgress({ readAt: null, paperAt: null }, 'paper', false)).toMatchObject({
      askInRegister: true,
      signOnPaper: false,
    });
  });

  it('refuses the register with paper only, for circulars', () => {
    expect(checkRegisterRead('paper', true)).toEqual({ ok: false, reason: 'read_on_paper' });
    expect(checkRegisterRead('paper', false)).toEqual({ ok: true });
    expect(checkRegisterRead('both', true)).toEqual({ ok: true });
  });

  it('records the sheet once, never for who read in the register', () => {
    expect(checkPaperRead('both', fresh)).toEqual({ ok: true });
    expect(checkPaperRead('register', fresh)).toEqual({ ok: false, reason: 'paper_not_used' });
    expect(checkPaperRead('both', { ...fresh, circular: false })).toEqual({
      ok: false,
      reason: 'not_a_circular',
    });
    expect(checkPaperRead('both', { ...fresh, withdrawn: true })).toEqual({
      ok: false,
      reason: 'communication_withdrawn',
    });
    expect(checkPaperRead('paper', { ...fresh, readInRegister: true })).toEqual({
      ok: false,
      reason: 'already_read',
    });
    expect(checkPaperRead('paper', { ...fresh, marked: true })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
  });

  it('counts where they acknowledged, and reminds only who has not anywhere', () => {
    const progress = [
      { userId: 'a', progress: { where: 'register' as const } },
      { userId: 'b', progress: { where: 'paper' as const } },
      { userId: 'c', progress: { where: null } },
    ];
    expect(readCounts(progress.map((p) => p.progress))).toEqual({
      total: 3,
      read: 2,
      readInRegister: 1,
      readOnPaper: 1,
      unread: 1,
    });
    expect(toRemind(progress)).toEqual(['c']);
  });
});

describe('adhesions collected on paper', () => {
  const strike = { circular: true, withdrawn: false, kind: 'strike' as const };

  it('takes the register unless the school collects only on paper', () => {
    expect(checkRegisterAdhesion('both')).toEqual({ ok: true });
    expect(checkRegisterAdhesion('paper')).toEqual({ ok: false, reason: 'adhesion_on_paper' });
  });

  it('records the choices the adhesion allows, where paper is used', () => {
    expect(checkPaperAdhesion('both', strike, 'undecided')).toEqual({ ok: true });
    expect(checkPaperAdhesion('register', strike, 'join')).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkPaperAdhesion('paper', { ...strike, kind: 'union_assembly' }, 'undecided')).toEqual(
      { ok: false, reason: 'choice_not_allowed' },
    );
    expect(checkPaperAdhesion('paper', { ...strike, kind: null }, 'join')).toEqual({
      ok: false,
      reason: 'no_adhesion_requested',
    });
    expect(checkPaperAdhesion('paper', { ...strike, withdrawn: true }, 'join')).toEqual({
      ok: false,
      reason: 'communication_withdrawn',
    });
  });

  it('counts the latest answers by where they were given', () => {
    const t = (h: number) => new Date(`2026-11-08T0${h}:00:00Z`);
    expect(
      adhesionsByChannel(
        ['a', 'b', 'c', 'd'],
        [
          { userId: 'a', choice: 'join', answeredAt: t(1), onPaper: false },
          // b answered in the register, then the office recorded the sheet: the latest counts.
          { userId: 'b', choice: 'join', answeredAt: t(1), onPaper: false },
          { userId: 'b', choice: 'not_join', answeredAt: t(2), onPaper: true },
          { userId: 'c', choice: 'undecided', answeredAt: t(3), onPaper: true },
          // Not a recipient: not counted.
          { userId: 'x', choice: 'join', answeredAt: t(3), onPaper: true },
        ],
      ),
    ).toEqual({
      register: { join: 1, notJoin: 0, undecided: 0 },
      paper: { join: 0, notJoin: 1, undecided: 1 },
    });
  });
});

describe('the printed sheet of a circular', () => {
  it('has the signature and the choices where the school takes paper', () => {
    expect(circularSheetLayout('strike', DEFAULT_CIRCULAR_PAPER_POLICY)).toEqual({
      signature: true,
      choices: ['join', 'not_join', 'undecided'],
    });
    expect(
      circularSheetLayout('strike', { acknowledgement: 'register', adhesion: 'register' }),
    ).toEqual({ signature: false, choices: [] });
    expect(circularSheetLayout(null, { acknowledgement: 'paper', adhesion: 'paper' })).toEqual({
      signature: true,
      choices: [],
    });
  });
});
