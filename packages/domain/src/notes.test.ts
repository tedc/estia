import { describe, expect, it } from 'vitest';
import { countsAsDisciplinary, noteKindOf } from './notes';

describe('countsAsDisciplinary', () => {
  it('follows the choice of the school for a note with a category', () => {
    expect(countsAsDisciplinary({ kind: 'didactic' }, { countsForRisk: true })).toBe(true);
    expect(countsAsDisciplinary({ kind: 'disciplinary' }, { countsForRisk: false })).toBe(false);
  });

  it('falls back on the kind for a note without a category', () => {
    expect(countsAsDisciplinary({ kind: 'disciplinary' }, null)).toBe(true);
    expect(countsAsDisciplinary({ kind: 'didactic' }, undefined)).toBe(false);
  });
});

describe('noteKindOf', () => {
  it('takes the base kind of the category', () => {
    expect(noteKindOf(undefined, { baseKind: 'didactic' })).toEqual({ ok: true, kind: 'didactic' });
    expect(noteKindOf('disciplinary', { baseKind: 'disciplinary' })).toEqual({
      ok: true,
      kind: 'disciplinary',
    });
  });

  it('refuses a kind that contradicts the category', () => {
    expect(noteKindOf('disciplinary', { baseKind: 'didactic' })).toEqual({
      ok: false,
      reason: 'kind_mismatch',
    });
  });

  it('wants a kind when there is no category', () => {
    expect(noteKindOf(undefined, null)).toEqual({ ok: false, reason: 'kind_required' });
    expect(noteKindOf('didactic', null)).toEqual({ ok: true, kind: 'didactic' });
  });
});
