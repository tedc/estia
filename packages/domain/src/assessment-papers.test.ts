import { describe, expect, it } from 'vitest';
import {
  ASSESSMENT_PAPER_TYPES,
  checkPaperRelease,
  DEFAULT_ASSESSMENT_PAPER_POLICY,
  paperAccess,
  paperReleaseFrom,
} from './assessment-papers';
import { checkUpload } from './files';

const open = { date: '2026-11-10', cancelled: false, released: false };

describe('paperAccess', () => {
  it('keeps the paper with its teacher and the presidenza until it is released', () => {
    expect(paperAccess('author', false)).toBe('write');
    expect(paperAccess('presidenza', false)).toBe('write');
    expect(paperAccess('class_teacher', false)).toBe('none');
    expect(paperAccess('class_member', false)).toBe('none');
    expect(paperAccess('other', false)).toBe('none');
  });

  it('shows it to the class once released, never to anyone else', () => {
    expect(paperAccess('class_member', true)).toBe('read');
    expect(paperAccess('class_teacher', true)).toBe('read');
    expect(paperAccess('other', true)).toBe('none');
  });

  it('lets the other teachers of the class read it before, when the school chooses so', () => {
    const policy = { ...DEFAULT_ASSESSMENT_PAPER_POLICY, classTeachersRead: true };
    expect(paperAccess('class_teacher', false, policy)).toBe('read');
    expect(paperAccess('class_member', false, policy)).toBe('none');
  });
});

describe('checkPaperRelease', () => {
  it('releases from the day after the test by default', () => {
    expect(paperReleaseFrom('2026-11-10')).toBe('2026-11-11');
    expect(checkPaperRelease(open, '2026-11-10')).toEqual({
      ok: false,
      reason: 'too_early',
      from: '2026-11-11',
    });
    expect(checkPaperRelease(open, '2026-11-11')).toEqual({ ok: true });
  });

  it('crosses months and years', () => {
    expect(paperReleaseFrom('2026-12-31')).toBe('2027-01-01');
    expect(paperReleaseFrom('2028-02-28')).toBe('2028-02-29');
  });

  it('follows the school: the day itself, or never', () => {
    const sameDay = { release: 'assessment_day', classTeachersRead: false } as const;
    expect(checkPaperRelease(open, '2026-11-10', sameDay)).toEqual({ ok: true });
    expect(checkPaperRelease(open, '2026-11-09', sameDay)).toMatchObject({ reason: 'too_early' });
    const never = { release: 'never', classTeachersRead: false } as const;
    expect(paperReleaseFrom('2026-11-10', never)).toBeNull();
    expect(checkPaperRelease(open, '2027-06-30', never)).toEqual({
      ok: false,
      reason: 'release_disabled',
    });
  });

  it('refuses a cancelled assessment and a second release', () => {
    expect(checkPaperRelease({ ...open, cancelled: true }, '2026-11-20')).toMatchObject({
      reason: 'assessment_cancelled',
    });
    expect(checkPaperRelease({ ...open, released: true }, '2026-11-20')).toMatchObject({
      reason: 'already_released',
    });
  });
});

describe('ASSESSMENT_PAPER_TYPES', () => {
  it('accepts the composer file, the print and the Word copy', () => {
    const allowedTypes = ASSESSMENT_PAPER_TYPES;
    const json = new TextEncoder().encode('{"formato":"verifiche/prova","versione":1,"dati":{}}');
    expect(
      checkUpload({ bytes: json, filename: 'frazioni.json', maxBytes: 1000, allowedTypes }),
    ).toMatchObject({ ok: true, contentType: 'application/json' });
    const pdf = new TextEncoder().encode('%PDF-1.7\n');
    expect(
      checkUpload({ bytes: pdf, filename: 'frazioni.pdf', maxBytes: 1000, allowedTypes }),
    ).toMatchObject({ ok: true });
    const docx = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    expect(
      checkUpload({ bytes: docx, filename: 'frazioni.docx', maxBytes: 1000, allowedTypes }),
    ).toMatchObject({ ok: true });
  });
});
