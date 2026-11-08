import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PUBLICATION_DAYS,
  DEFAULT_TRANSPARENCY_SECTIONS,
  isTransparencySlug,
  parentTransparencySlug,
  publicationDays,
  publicationDaysByKind,
  publicationPeriod,
  publicationReport,
  publicNoticeSignature,
  publicNoticeStatus,
  transparencyExpiresOn,
  transparencyIsPublic,
} from './albo';
import { PUBLIC_NOTICE_KINDS } from './vocabulary';

describe('albo online', () => {
  it('publishes for fifteen days by default, both ends included', () => {
    for (const kind of PUBLIC_NOTICE_KINDS) expect(DEFAULT_PUBLICATION_DAYS[kind]).toBe(15);
    expect(publicationPeriod('2026-10-21', 15)).toEqual({
      from: '2026-10-21',
      until: '2026-11-04',
    });
    expect(publicationPeriod('2026-12-25', 15).until).toBe('2027-01-08');
    expect(publicationPeriod('2026-10-21', 1).until).toBe('2026-10-21');
  });

  it('uses the days the school chose for the kind, unless the publisher says otherwise', () => {
    const school = publicationDaysByKind({ call: 30, ranking: 10 });
    expect(school).toEqual({ ...DEFAULT_PUBLICATION_DAYS, call: 30, ranking: 10 });
    expect(publicationDays('call', school)).toBe(30);
    expect(publicationDays('decree', school)).toBe(15);
    expect(publicationDays('call', school, 7)).toBe(7);
    expect(publicationDays('ranking', DEFAULT_PUBLICATION_DAYS)).toBe(15);
  });

  it('keeps the starting value where the stored choice is missing or not acceptable', () => {
    expect(publicationDaysByKind({})).toEqual(DEFAULT_PUBLICATION_DAYS);
    const school = publicationDaysByKind({
      decree: 0,
      call: 400,
      ranking: 2.5,
      award: '20',
      other: 366,
      unknown: 12,
    });
    expect(school).toEqual({ ...DEFAULT_PUBLICATION_DAYS, other: 366 });
    expect(Object.keys(school)).not.toContain('unknown');
  });

  it('derives the state from the dates: archived the day after the period', () => {
    const notice = { publishedFrom: '2026-10-21', publishedUntil: '2026-11-04', cancelled: false };
    expect(publicNoticeStatus(notice, '2026-10-20')).toBe('scheduled');
    expect(publicNoticeStatus(notice, '2026-10-21')).toBe('published');
    expect(publicNoticeStatus(notice, '2026-11-04')).toBe('published');
    expect(publicNoticeStatus(notice, '2026-11-05')).toBe('archived');
    expect(publicNoticeStatus({ ...notice, cancelled: true }, '2026-10-22')).toBe('cancelled');
    expect(publicNoticeSignature(12, 2026)).toBe('12/2026');
  });
});

describe('amministrazione trasparente', () => {
  it('accepts section paths up to three levels and finds the parent', () => {
    expect(isTransparencySlug('bilanci')).toBe(true);
    expect(isTransparencySlug('bilanci/bilancio-preventivo-consuntivo')).toBe(true);
    expect(isTransparencySlug('a/b/c')).toBe(true);
    expect(isTransparencySlug('a/b/c/d')).toBe(false);
    expect(isTransparencySlug('Bilanci')).toBe(false);
    expect(isTransparencySlug('bilanci/')).toBe(false);
    expect(isTransparencySlug('-bilanci')).toBe(false);
    expect(parentTransparencySlug('bilanci/bilancio-preventivo-consuntivo')).toBe('bilanci');
    expect(parentTransparencySlug('bilanci')).toBeNull();
  });

  it('lists every parent before its sections, each path once', () => {
    const seen = new Set<string>();
    for (const s of DEFAULT_TRANSPARENCY_SECTIONS) {
      expect(isTransparencySlug(s.slug)).toBe(true);
      const parent = parentTransparencySlug(s.slug);
      if (parent) expect(seen.has(parent)).toBe(true);
      expect(seen.has(s.slug)).toBe(false);
      seen.add(s.slug);
    }
  });
});

describe('transparency contents expire after five years', () => {
  it('counts five years from 1 January of the following year', () => {
    expect(transparencyExpiresOn('2020-03-15')).toBe('2026-01-01');
    expect(transparencyIsPublic('2020-03-15', '2025-12-31')).toBe(true);
    expect(transparencyIsPublic('2020-03-15', '2026-01-01')).toBe(false);
  });
});

describe('publicationReport', () => {
  const notice = {
    signature: '12/2026',
    subject: 'Delibera n. 3 del consiglio di istituto',
    publishedFrom: '2026-10-01',
    publishedUntil: '2026-10-15',
    cancelled: false,
    documentSha256: 'cd'.repeat(32),
  };

  it('attests the whole period with the hash, once it has ended', () => {
    const report = publicationReport(notice, 'Liceo di prova', '2026-10-16');
    expect(report).toMatchObject({ ok: true, days: 15 });
    expect(report.ok && report.statement).toMatch(
      /dal 01\/10\/2026 al 15\/10\/2026, per 15 giorni/,
    );
    expect(report.ok && report.statement).toContain('cd'.repeat(32));
  });

  it('is refused during the publication and for an annulled act', () => {
    expect(publicationReport(notice, 'Liceo', '2026-10-15')).toEqual({
      ok: false,
      reason: 'publication_not_ended',
    });
    expect(publicationReport({ ...notice, cancelled: true }, 'Liceo', '2026-11-01')).toEqual({
      ok: false,
      reason: 'notice_cancelled',
    });
  });
});
