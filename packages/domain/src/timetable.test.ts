import { describe, expect, it } from 'vitest';
import {
  annualMinutesFromTimetable,
  entriesOn,
  isoWeekday,
  parseTimetableRow,
  rangesOverlap,
  type TimetableEntry,
  timetableClashes,
  weeklyMinutes,
} from './timetable';

const entry = (overrides: Partial<TimetableEntry> = {}): TimetableEntry => ({
  weekday: 1,
  slot: 1,
  durationMinutes: 60,
  validFrom: '2026-09-14',
  validTo: null,
  ...overrides,
});

describe('isoWeekday', () => {
  it.each([
    ['2026-10-19', 1],
    ['2026-10-24', 6],
    ['2026-10-25', 7],
  ])('%s is weekday %i', (date, weekday) => {
    expect(isoWeekday(date)).toBe(weekday);
  });

  it('refuses impossible dates', () => {
    expect(() => isoWeekday('2026-13-01')).toThrow(RangeError);
  });
});

describe('entriesOn', () => {
  it('keeps the entries of that weekday valid on that date', () => {
    const monday = entry({ slot: 2 });
    const tuesday = entry({ weekday: 2 });
    const ended = entry({ slot: 3, validTo: '2026-10-01' });
    const future = entry({ slot: 4, validFrom: '2026-11-02' });
    expect(entriesOn([monday, tuesday, ended, future], '2026-10-19')).toEqual([monday]);
  });

  it('includes the first and the last valid day', () => {
    const e = entry({ validFrom: '2026-10-19', validTo: '2026-10-26' });
    expect(entriesOn([e], '2026-10-19')).toEqual([e]);
    expect(entriesOn([e], '2026-10-26')).toEqual([e]);
  });
});

describe('rangesOverlap', () => {
  it('detects shared days, open ends included', () => {
    expect(rangesOverlap(entry(), entry({ validFrom: '2027-01-01' }))).toBe(true);
    expect(
      rangesOverlap(entry({ validTo: '2026-10-31' }), entry({ validFrom: '2026-10-31' })),
    ).toBe(true);
    expect(
      rangesOverlap(entry({ validTo: '2026-10-30' }), entry({ validFrom: '2026-10-31' })),
    ).toBe(false);
  });
});

describe('weeklyMinutes', () => {
  it('sums the hours of the week', () => {
    expect(
      weeklyMinutes([entry(), entry({ slot: 2, durationMinutes: 50 }), entry({ weekday: 3 })]),
    ).toBe(170);
  });

  it('counts a co-taught hour once', () => {
    expect(weeklyMinutes([entry(), entry()])).toBe(60);
  });

  it('is zero without entries', () => {
    expect(weeklyMinutes([])).toBe(0);
  });
});

describe('annualMinutesFromTimetable', () => {
  // 32 hours a week, as in the second two years of an istituto professionale.
  const week = Array.from({ length: 32 }, (_, i) =>
    entry({ weekday: (i % 6) + 1, slot: Math.floor(i / 6) + 1 }),
  );

  it('is weekly minutes × 33 weeks by default', () => {
    expect(annualMinutesFromTimetable(week, '2026-10-19')).toBe(32 * 60 * 33);
  });

  it('uses the weeks it is given', () => {
    expect(annualMinutesFromTimetable(week, '2026-10-19', 34)).toBe(32 * 60 * 34);
  });

  it('uses only the timetable valid on the reference date', () => {
    const provisional = entry({ validTo: '2026-09-30' });
    const final = [entry({ validFrom: '2026-10-01' }), entry({ validFrom: '2026-10-01', slot: 2 })];
    expect(annualMinutesFromTimetable([provisional, ...final], '2026-09-20')).toBe(60 * 33);
    expect(annualMinutesFromTimetable([provisional, ...final], '2026-10-19')).toBe(120 * 33);
  });

  it('is null without a timetable, so the school number applies', () => {
    expect(annualMinutesFromTimetable([], '2026-10-19')).toBeNull();
    expect(
      annualMinutesFromTimetable([entry({ validFrom: '2027-01-01' })], '2026-10-19'),
    ).toBeNull();
  });
});

describe('timetable files', () => {
  const row = (extra: Record<string, string> = {}) => ({
    classe: '4ª B',
    giorno: 'martedì',
    ora: '2',
    materia: 'Matematica',
    docente: 'Rossi@Example.test',
    ...extra,
  });

  it('reads a row with Italian day names and default duration', () => {
    expect(parseTimetableRow(row())).toEqual({
      ok: true,
      row: {
        level: 4,
        section: 'B',
        weekday: 2,
        slot: 2,
        subject: 'Matematica',
        teacher: 'rossi@example.test',
        durationMinutes: 60,
      },
    });
    expect(parseTimetableRow(row({ classe: '4B', giorno: '2', durata: '50' }))).toMatchObject({
      ok: true,
      row: { level: 4, section: 'B', durationMinutes: 50 },
    });
  });

  it('lists what is wrong in a row', () => {
    const result = parseTimetableRow(row({ classe: 'quarta', giorno: 'festa', ora: '13' }));
    expect(result.ok).toBe(false);
    expect(result.ok ? [] : result.messages).toHaveLength(3);
  });

  it('finds clashes inside the file', () => {
    const parsed = [row(), row({ materia: 'Fisica' }), row({ classe: '5A' })].map((r) => {
      const p = parseTimetableRow(r);
      return p.ok ? p.row : null;
    });
    const clashes = timetableClashes(parsed);
    expect([...clashes.keys()]).toEqual([1, 2]);
    expect(clashes.get(1)).toMatch(/classe/);
    expect(clashes.get(2)).toMatch(/docente/);
  });
});
