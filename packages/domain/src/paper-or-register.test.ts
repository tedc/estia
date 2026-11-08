import { describe, expect, it } from 'vitest';
import {
  ACT_CHANNELS,
  actChannelOf,
  actProgress,
  checkPaperRecord,
  inRegister,
  onPaper,
  paperInUse,
} from './paper-or-register';

const at = '2026-11-08T08:00:00.000Z';
const later = '2026-11-08T10:00:00.000Z';
const nothing = { registerAt: null, paperAt: null };

describe('channels', () => {
  it('says which forms a step takes', () => {
    expect(ACT_CHANNELS).toEqual(['register', 'paper', 'both']);
    expect(ACT_CHANNELS.map(inRegister)).toEqual([true, false, true]);
    expect(ACT_CHANNELS.map(onPaper)).toEqual([false, true, true]);
    expect(paperInUse('register')).toBe(false);
    expect(paperInUse(['register', 'both'])).toBe(true);
    expect(paperInUse([])).toBe(false);
  });

  it('reads a value it no longer knows as the fallback, both unless told', () => {
    expect(actChannelOf('paper')).toBe('paper');
    expect(actChannelOf('fax')).toBe('both');
    expect(actChannelOf('fax', 'register')).toBe('register');
  });
});

describe('actProgress', () => {
  it('starts with both: the register asks, the sheet keeps the box', () => {
    expect(actProgress(nothing)).toEqual({
      where: null,
      at: null,
      askInRegister: true,
      signOnPaper: true,
    });
  });

  it('done in the register: nobody asks, the sheet marks it, and it wins over paper', () => {
    expect(actProgress({ registerAt: at, paperAt: null })).toEqual({
      where: 'register',
      at,
      askInRegister: false,
      signOnPaper: false,
    });
    expect(actProgress({ registerAt: later, paperAt: at }, 'both')).toMatchObject({
      where: 'register',
      at: later,
    });
  });

  it('counts the paper record only where the school takes paper', () => {
    expect(actProgress({ registerAt: null, paperAt: at }, 'paper')).toEqual({
      where: 'paper',
      at,
      askInRegister: false,
      signOnPaper: false,
    });
    // Register only: an old paper record does not do the act, the register still asks.
    expect(actProgress({ registerAt: null, paperAt: at }, 'register')).toEqual({
      where: null,
      at: null,
      askInRegister: true,
      signOnPaper: false,
    });
  });

  it('with paper only the register asks nothing; what was done in it stays', () => {
    expect(actProgress(nothing, 'paper')).toMatchObject({
      askInRegister: false,
      signOnPaper: true,
    });
    expect(actProgress({ registerAt: at, paperAt: null }, 'paper').where).toBe('register');
  });
});

describe('checkPaperRecord', () => {
  it('refuses paper the school does not use, a closed act, a second standing record', () => {
    expect(checkPaperRecord('both', { marked: false })).toEqual({ ok: true });
    expect(checkPaperRecord(['register', 'register'], { marked: false })).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkPaperRecord('paper', { marked: true, refusal: 'act_cancelled' })).toEqual({
      ok: false,
      reason: 'act_cancelled',
    });
    expect(checkPaperRecord('paper', { marked: true, refusal: null })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
    // The school's choice comes first: with the register only the flow's own reason is not reached.
    expect(checkPaperRecord('register', { marked: true, refusal: 'act_cancelled' })).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
  });
});
