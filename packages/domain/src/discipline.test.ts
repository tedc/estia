import { describe, expect, it } from 'vitest';
import {
  checkAppeal,
  checkDisciplinaryMeasure,
  type MeasureDraft,
  suspensionDays,
} from './discipline';

const suspension: MeasureDraft = {
  body: 'class_council',
  kind: 'suspension',
  decidedOn: '2026-10-21',
  startsOn: '2026-10-23',
  endsOn: '2026-10-24',
  days: 2,
};

describe('checkDisciplinaryMeasure', () => {
  it('accepts a suspension of the class council and a warning without days', () => {
    expect(checkDisciplinaryMeasure(suspension)).toEqual({ ok: true });
    expect(
      checkDisciplinaryMeasure({
        ...suspension,
        kind: 'warning',
        days: null,
        startsOn: null,
        endsOn: null,
      }),
    ).toEqual({ ok: true });
  });

  it('wants days and a first day for a suspension, and no days otherwise', () => {
    expect(checkDisciplinaryMeasure({ ...suspension, days: null }).ok).toBe(false);
    expect(checkDisciplinaryMeasure({ ...suspension, days: 0 })).toEqual({
      ok: false,
      reason: 'days_required',
    });
    expect(checkDisciplinaryMeasure({ ...suspension, startsOn: null, endsOn: null })).toEqual({
      ok: false,
      reason: 'start_required',
    });
    expect(checkDisciplinaryMeasure({ ...suspension, kind: 'community_service' })).toEqual({
      ok: false,
      reason: 'days_not_allowed',
    });
  });

  it('keeps dates in order', () => {
    expect(checkDisciplinaryMeasure({ ...suspension, startsOn: '2026-10-20' })).toEqual({
      ok: false,
      reason: 'dates_out_of_order',
    });
    expect(checkDisciplinaryMeasure({ ...suspension, endsOn: '2026-10-22' }).ok).toBe(false);
  });

  it('leaves long suspensions to the school council, with the limit as a parameter', () => {
    const long = { ...suspension, days: 16, endsOn: null };
    expect(checkDisciplinaryMeasure(long)).toEqual({ ok: false, reason: 'body_not_competent' });
    expect(checkDisciplinaryMeasure({ ...long, body: 'school_council' })).toEqual({ ok: true });
    expect(checkDisciplinaryMeasure({ ...long, days: 15 })).toEqual({ ok: true });
    expect(checkDisciplinaryMeasure({ ...long, days: 11 }, 10).ok).toBe(false);
  });
});

describe('checkAppeal', () => {
  it('accepts an appeal within 15 days of the decision, not after', () => {
    expect(checkAppeal('2026-10-01', '2026-10-16')).toEqual({ ok: true });
    expect(checkAppeal('2026-10-01', '2026-10-17')).toEqual({
      ok: false,
      reason: 'appeal_out_of_time',
    });
    expect(checkAppeal('2026-10-01', '2026-10-20', 30)).toEqual({ ok: true });
  });
});

describe('suspensionDays', () => {
  const lessonDays = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];

  it('counts lesson days from the start, or takes the dates given', () => {
    const base = { kind: 'suspension' as const, startsOn: '2026-10-20', endsOn: null, days: 2 };
    expect(suspensionDays(base, lessonDays)).toEqual(['2026-10-20', '2026-10-21']);
    expect(suspensionDays({ ...base, endsOn: '2026-10-23', days: 4 }, lessonDays)).toHaveLength(4);
  });

  it('keeps in class a suspension with attendance, and other measures', () => {
    const withAttendance = {
      kind: 'suspension_with_attendance' as const,
      startsOn: '2026-10-20',
      endsOn: null,
      days: 2,
    };
    expect(suspensionDays(withAttendance, lessonDays)).toEqual([]);
    expect(
      suspensionDays({ kind: 'warning', startsOn: null, endsOn: null, days: null }, lessonDays),
    ).toEqual([]);
  });
});
