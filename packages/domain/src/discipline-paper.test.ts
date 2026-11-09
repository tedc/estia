import { describe, expect, it } from 'vitest';
import {
  checkMeasureDelivery,
  checkPaperAppeal,
  checkRegisterStep,
  DEFAULT_DISCIPLINE_PAPER_POLICY,
  measureNoticeProgress,
  noteAcknowledgementProgress,
  noteAcknowledgementScopeOf,
  noteAsksAcknowledgement,
} from './discipline-paper';

const both = DEFAULT_DISCIPLINE_PAPER_POLICY;

describe('measureNoticeProgress', () => {
  it('asks the family in the register and on paper until one is done', () => {
    expect(measureNoticeProgress({ firstViewAt: null, deliveredOn: null }, both)).toEqual({
      where: null,
      at: null,
      askInRegister: true,
      signOnPaper: true,
    });
  });

  it('a notice in the register wins over the receipt', () => {
    const p = measureNoticeProgress(
      { firstViewAt: '2026-11-08T09:00:00.000Z', deliveredOn: '2026-11-09' },
      both,
    );
    expect(p.where).toBe('register');
    expect(p.at).toBe('2026-11-08T09:00:00.000Z');
  });

  it('the receipt counts where the school takes paper, with its day', () => {
    const trace = { firstViewAt: null, deliveredOn: '2026-11-09' };
    expect(measureNoticeProgress(trace, { measureNotice: 'paper' })).toMatchObject({
      where: 'paper',
      at: '2026-11-09',
      askInRegister: false,
    });
    expect(measureNoticeProgress(trace, { measureNotice: 'register' }).where).toBeNull();
  });

  it('a cancelled measure asks nothing', () => {
    const p = measureNoticeProgress({ firstViewAt: null, deliveredOn: null }, both, true);
    expect(p.askInRegister).toBe(false);
    expect(p.signOnPaper).toBe(false);
  });
});

describe('notes and their «visto»', () => {
  const note = { countsAsDisciplinary: true, visibleToFamily: true, cancelled: false };

  it('asks for the notes the school says', () => {
    expect(noteAsksAcknowledgement('disciplinary', note)).toBe(true);
    expect(noteAsksAcknowledgement('disciplinary', { ...note, countsAsDisciplinary: false })).toBe(
      false,
    );
    expect(noteAsksAcknowledgement('all', { ...note, countsAsDisciplinary: false })).toBe(true);
    expect(noteAsksAcknowledgement('none', note)).toBe(false);
  });

  it('never for a note the family does not see, or a cancelled one', () => {
    expect(noteAsksAcknowledgement('all', { ...note, visibleToFamily: false })).toBe(false);
    expect(noteAsksAcknowledgement('all', { ...note, cancelled: true })).toBe(false);
  });

  it('an unknown stored scope reads as the disciplinary notes', () => {
    expect(noteAcknowledgementScopeOf('all')).toBe('all');
    expect(noteAcknowledgementScopeOf('sometimes')).toBe('disciplinary');
  });

  it('the diary signature counts where paper is taken', () => {
    const trace = { firstViewAt: null, paperAt: '2026-11-08T10:00:00.000Z' };
    expect(noteAcknowledgementProgress(trace, both, true).where).toBe('paper');
    expect(noteAcknowledgementProgress(trace, { noteAcknowledgement: 'register' }, true)).toEqual({
      where: null,
      at: null,
      askInRegister: true,
      signOnPaper: false,
    });
  });

  it('a note that asks no «visto» asks nothing, but shows what was done', () => {
    const p = noteAcknowledgementProgress(
      { firstViewAt: '2026-11-08T10:00:00.000Z', paperAt: null },
      both,
      false,
    );
    expect(p.where).toBe('register');
    expect(noteAcknowledgementProgress({ firstViewAt: null, paperAt: null }, both, false)).toEqual({
      where: null,
      at: null,
      askInRegister: false,
      signOnPaper: false,
    });
  });
});

describe('checkRegisterStep', () => {
  it('refuses the register where the school uses only paper', () => {
    expect(checkRegisterStep('paper')).toEqual({ ok: false, reason: 'register_not_used' });
    expect(checkRegisterStep('both')).toEqual({ ok: true });
  });
});

describe('checkMeasureDelivery', () => {
  const state = {
    measureCancelled: false,
    marked: false,
    decidedOn: '2026-11-02',
    deliveredOn: '2026-11-04',
    today: '2026-11-08',
  };

  it('records a receipt where paper is taken', () => {
    expect(checkMeasureDelivery(both, state)).toEqual({ ok: true });
    expect(checkMeasureDelivery({ measureNotice: 'register' }, state)).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
  });

  it('refuses a cancelled measure, a day out of range, a second receipt', () => {
    expect(checkMeasureDelivery(both, { ...state, measureCancelled: true })).toMatchObject({
      reason: 'measure_cancelled',
    });
    expect(checkMeasureDelivery(both, { ...state, deliveredOn: '2026-11-01' })).toMatchObject({
      reason: 'delivery_date',
    });
    expect(checkMeasureDelivery(both, { ...state, deliveredOn: '2026-11-09' })).toMatchObject({
      reason: 'delivery_date',
    });
    expect(checkMeasureDelivery(both, { ...state, marked: true })).toMatchObject({
      reason: 'already_marked',
    });
  });
});

describe('checkPaperAppeal', () => {
  const state = {
    measureCancelled: false,
    standingAppeal: false,
    decidedOn: '2026-10-20',
    filedOn: '2026-11-04',
    today: '2026-11-08',
  };

  it('counts the term from the day the appeal was presented, not from today', () => {
    // Recorded on 8/11, 19 days after the decision, but presented on 4/11: in time.
    expect(checkPaperAppeal(both, state)).toEqual({ ok: true });
    expect(checkPaperAppeal(both, { ...state, filedOn: '2026-11-05' })).toEqual({
      ok: false,
      reason: 'appeal_out_of_time',
    });
  });

  it('the days of the term are a parameter', () => {
    expect(checkPaperAppeal(both, { ...state, filedOn: '2026-11-08' }, 30)).toEqual({ ok: true });
  });

  it('refuses where paper is not taken, a cancelled measure, odd dates, a second appeal', () => {
    expect(checkPaperAppeal({ appeal: 'register' }, state)).toMatchObject({
      reason: 'paper_not_used',
    });
    expect(checkPaperAppeal(both, { ...state, measureCancelled: true })).toMatchObject({
      reason: 'measure_cancelled',
    });
    expect(checkPaperAppeal(both, { ...state, filedOn: '2026-10-19' })).toMatchObject({
      reason: 'filed_date',
    });
    expect(checkPaperAppeal(both, { ...state, filedOn: '2026-11-09' })).toMatchObject({
      reason: 'filed_date',
    });
    expect(checkPaperAppeal(both, { ...state, standingAppeal: true })).toMatchObject({
      reason: 'appeal_standing',
    });
  });
});
