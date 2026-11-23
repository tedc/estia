import { describe, expect, it } from 'vitest';
import {
  canonicalJson,
  checkDrawerWithdrawal,
  checkNewDrawerVersion,
  drawerFingerprint,
  normalizeDrawerFolder,
  normalizeDrawerTopics,
} from './drawer';

describe('a new version of a drawer item', () => {
  it('follows the version the teacher was working on', () => {
    expect(checkNewDrawerVersion(3, 3)).toEqual({ ok: true, version: 4 });
  });

  it('refuses when a newer version was saved in the meantime, saying which', () => {
    expect(checkNewDrawerVersion(5, 3)).toEqual({
      ok: false,
      reason: 'version_conflict',
      latest: 5,
    });
  });

  it('refuses a version that does not exist yet', () => {
    expect(checkNewDrawerVersion(2, 4)).toEqual({
      ok: false,
      reason: 'unknown_version',
      latest: 2,
    });
  });
});

describe('the folder of a drawer item', () => {
  it('trims every level and keeps the slashes between them', () => {
    expect(normalizeDrawerFolder('  Seconde / Romanico  /Pievi ')).toEqual({
      ok: true,
      folder: 'Seconde/Romanico/Pievi',
    });
  });

  it('is none when empty', () => {
    expect(normalizeDrawerFolder('  /  ')).toEqual({ ok: true, folder: null });
  });

  it('refuses too many levels or a level too long', () => {
    expect(normalizeDrawerFolder('a/b/c/d/e/f/g/h/i')).toEqual({ ok: false, reason: 'too_deep' });
    expect(normalizeDrawerFolder('x'.repeat(81))).toEqual({ ok: false, reason: 'too_long' });
  });
});

describe('the topics of a drawer item', () => {
  it('trims, drops empty ones and repeats regardless of case', () => {
    expect(normalizeDrawerTopics([' Frazioni ', '', 'frazioni', 'Equivalenza'])).toEqual([
      'Frazioni',
      'Equivalenza',
    ]);
  });
});

describe('withdrawing a drawer item', () => {
  it('is allowed once, with a reason', () => {
    expect(
      checkDrawerWithdrawal({ withdrawn: false, givenPapers: 0, acknowledged: false }),
    ).toEqual({ ok: true });
    expect(checkDrawerWithdrawal({ withdrawn: true, givenPapers: 0, acknowledged: true })).toEqual({
      ok: false,
      reason: 'already_withdrawn',
    });
  });

  it('asks to say so when a version was given as the paper of an assessment', () => {
    expect(
      checkDrawerWithdrawal({ withdrawn: false, givenPapers: 2, acknowledged: false }),
    ).toEqual({ ok: false, reason: 'given_as_paper', givenPapers: 2 });
    expect(checkDrawerWithdrawal({ withdrawn: false, givenPapers: 2, acknowledged: true })).toEqual(
      {
        ok: true,
      },
    );
  });
});

describe('the fingerprint of a version', () => {
  it('does not depend on the order of the keys', () => {
    expect(canonicalJson({ b: 1, a: [{ d: 2, c: 3 }] })).toBe('{"a":[{"c":3,"d":2}],"b":1}');
    expect(drawerFingerprint({ b: 1, a: 2 })).toBe(drawerFingerprint({ a: 2, b: 1 }));
    expect(drawerFingerprint({ a: 1 })).toMatch(/^[0-9a-f]{64}$/);
    expect(drawerFingerprint({ a: 1 })).not.toBe(drawerFingerprint({ a: 2 }));
  });
});
