import { describe, expect, it } from 'vitest';
import {
  checkLessonPaperSignature,
  DEFAULT_PAPER_REGISTER_POLICY,
  drillSummary,
  hourCountsSigned,
  hourProgress,
  rollCallOf,
  rollCallSourceAllowed,
} from './paper-register';

const at = '2026-11-08T08:00:00.000Z';
const later = '2026-11-08T10:00:00.000Z';

describe('hours signed on paper', () => {
  it('starts as before: the register only, both forms for the roll call', () => {
    expect(DEFAULT_PAPER_REGISTER_POLICY).toEqual({
      lessonSignature: 'register',
      evacuationRollCall: 'both',
    });
  });

  it('lets the register signature win over the paper one', () => {
    expect(hourProgress({ registerSignedAt: later, paperSignedAt: at }, 'both')).toEqual({
      where: 'register',
      at: later,
      askInRegister: false,
      signOnPaper: false,
    });
  });

  it('counts the paper only where the school takes paper', () => {
    const paper = { registerSignedAt: null, paperSignedAt: at };
    expect(hourCountsSigned(paper, 'both')).toBe(true);
    expect(hourCountsSigned(paper, 'paper')).toBe(true);
    expect(hourCountsSigned(paper, 'register')).toBe(false);
    expect(hourProgress(paper, 'both').askInRegister).toBe(false);
  });

  it('does not ask in the register when the school uses only paper', () => {
    const none = { registerSignedAt: null, paperSignedAt: null };
    expect(hourProgress(none, 'paper')).toMatchObject({ askInRegister: false, signOnPaper: true });
    expect(hourProgress(none, 'register')).toMatchObject({
      askInRegister: true,
      signOnPaper: false,
    });
  });

  it('refuses a paper record without paper, for a later day, or twice', () => {
    const today = '2026-11-08';
    expect(checkLessonPaperSignature('register', { date: today, today, marked: false })).toEqual({
      ok: false,
      reason: 'paper_not_used',
    });
    expect(checkLessonPaperSignature('both', { date: '2026-11-09', today, marked: false })).toEqual(
      { ok: false, reason: 'future_day' },
    );
    expect(checkLessonPaperSignature('paper', { date: today, today, marked: true })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
    expect(checkLessonPaperSignature('both', { date: '2026-11-02', today, marked: false })).toEqual(
      { ok: true },
    );
  });
});

describe('roll call at the assembly point', () => {
  it('follows the school on who saves it', () => {
    expect(rollCallSourceAllowed('both', 'register')).toBe(true);
    expect(rollCallSourceAllowed('both', 'paper')).toBe(true);
    expect(rollCallSourceAllowed('register', 'paper')).toBe(false);
    expect(rollCallSourceAllowed('paper', 'register')).toBe(false);
  });

  it('splits the expected into present and missing, and notes who was not expected', () => {
    expect(rollCallOf(['a', 'b', 'c'], ['a', 'b', 'c', 'd'], ['c', 'a', 'd', 'a'])).toEqual({
      ok: true,
      rollCall: { present: ['a', 'c'], missing: ['b'], extra: ['d'] },
    });
  });

  it('refuses a student of another class, or a list with nobody', () => {
    expect(rollCallOf(['a'], ['a'], ['z'])).toEqual({ ok: false, reason: 'not_enrolled' });
    expect(rollCallOf([], ['a'], [])).toEqual({ ok: false, reason: 'nobody_expected' });
  });

  it('sums up the year by class, also the classes without one', () => {
    expect(
      drillSummary(
        ['c1', 'c2'],
        [
          { classGroupId: 'c1', date: '2026-10-10', drill: true, missing: 0 },
          { classGroupId: 'c1', date: '2027-02-03', drill: true, missing: 1 },
          { classGroupId: 'c1', date: '2026-12-01', drill: false, missing: 0 },
        ],
      ),
    ).toEqual([
      { classGroupId: 'c1', drills: 2, other: 1, withMissing: 1, lastOn: '2027-02-03' },
      { classGroupId: 'c2', drills: 0, other: 0, withMissing: 0, lastOn: null },
    ]);
  });
});
