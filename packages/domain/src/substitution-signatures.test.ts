import { describe, expect, it } from 'vitest';
import {
  checkPaperSignature,
  DEFAULT_SUBSTITUTION_SIGNATURE_POLICY,
  sheetHasSignatures,
  signatureChannelOf,
  substitutionProgress,
} from './substitution-signatures';

const nothing = { seenAt: null, paperSignedAt: null, lessonSignedAt: null };
const at = '2026-11-08T08:00:00.000Z';

describe('substitutionProgress', () => {
  it('starts with both: the register asks, the sheet keeps the box', () => {
    expect(DEFAULT_SUBSTITUTION_SIGNATURE_POLICY).toEqual({
      acknowledgement: 'both',
      lessonSignature: 'both',
    });
    expect(substitutionProgress(nothing)).toEqual({
      seen: null,
      signed: null,
      askAcknowledgement: true,
      askLessonSignature: true,
      signOnSheet: true,
    });
  });

  it('marks the register signatures on the sheet: only who did nothing signs the paper', () => {
    expect(substitutionProgress({ ...nothing, seenAt: at, lessonSignedAt: at })).toMatchObject({
      seen: 'register',
      signed: 'register',
      askAcknowledgement: false,
      askLessonSignature: false,
      signOnSheet: false,
    });
    // Notice taken, hour not signed yet: the sheet still wants the signature.
    expect(substitutionProgress({ ...nothing, seenAt: at }).signOnSheet).toBe(true);
  });

  it('counts the paper mark as notice and signature where the school takes paper', () => {
    const paper = { ...nothing, paperSignedAt: at };
    expect(substitutionProgress(paper)).toEqual({
      seen: 'paper',
      signed: 'paper',
      askAcknowledgement: false,
      askLessonSignature: false,
      signOnSheet: false,
    });
    // Notice on paper, the hour only in the register: the register still asks for the signature.
    expect(
      substitutionProgress(paper, { acknowledgement: 'paper', lessonSignature: 'register' }),
    ).toMatchObject({ seen: 'paper', signed: null, askLessonSignature: true });
  });

  it('with paper only, the register asks nothing; with register only, the sheet has no box', () => {
    expect(
      substitutionProgress(nothing, { acknowledgement: 'paper', lessonSignature: 'paper' }),
    ).toMatchObject({ askAcknowledgement: false, askLessonSignature: false, signOnSheet: true });
    expect(
      substitutionProgress(nothing, { acknowledgement: 'register', lessonSignature: 'register' }),
    ).toMatchObject({ askAcknowledgement: true, askLessonSignature: true, signOnSheet: false });
    // What was done stays: a notice in the register is still «nel registro».
    expect(
      substitutionProgress(
        { ...nothing, seenAt: at },
        { acknowledgement: 'paper', lessonSignature: 'paper' },
      ).seen,
    ).toBe('register');
  });
});

describe('sheetHasSignatures and checkPaperSignature', () => {
  it('keeps the box unless the school uses only the register', () => {
    expect(sheetHasSignatures({ acknowledgement: 'register', lessonSignature: 'register' })).toBe(
      false,
    );
    expect(sheetHasSignatures({ acknowledgement: 'register', lessonSignature: 'both' })).toBe(true);
    expect(sheetHasSignatures({ acknowledgement: 'paper', lessonSignature: 'register' })).toBe(
      true,
    );
  });

  it('refuses a paper mark the school does not use, on a cancelled or already marked hour', () => {
    const both = DEFAULT_SUBSTITUTION_SIGNATURE_POLICY;
    expect(checkPaperSignature(both, { cancelled: false, marked: false })).toEqual({ ok: true });
    expect(
      checkPaperSignature(
        { acknowledgement: 'register', lessonSignature: 'register' },
        { cancelled: false, marked: false },
      ),
    ).toEqual({ ok: false, reason: 'paper_not_used' });
    expect(checkPaperSignature(both, { cancelled: true, marked: false })).toEqual({
      ok: false,
      reason: 'substitution_cancelled',
    });
    expect(checkPaperSignature(both, { cancelled: false, marked: true })).toEqual({
      ok: false,
      reason: 'already_marked',
    });
  });

  it('reads a value it no longer knows as both', () => {
    expect(signatureChannelOf('paper')).toBe('paper');
    expect(signatureChannelOf('fax')).toBe('both');
  });
});
