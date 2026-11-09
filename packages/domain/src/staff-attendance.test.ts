import { describe, expect, it } from 'vitest';
import { lastDayOfMonth } from './extra-hours';
import {
  attendanceDay,
  attendanceTotals,
  checkClockIn,
  checkMonthClosing,
  checkRestRequest,
  checkScheduleBlock,
  clockRecordingOf,
  clockSourcesFor,
  DEFAULT_STAFF_ATTENDANCE_POLICY,
  daysOfMonth,
  knownClosureKinds,
  parseClockFile,
  type ScheduleBlock,
  scheduleOn,
} from './staff-attendance';

const morning = { startsAt: '07:30', endsAt: '14:42' }; // 7h12
const block = (over: Partial<ScheduleBlock> = {}): ScheduleBlock => ({
  weekday: 2,
  kind: 'shift',
  startsAt: '07:30',
  endsAt: '13:30',
  validFrom: '2026-09-01',
  validTo: null,
  ...over,
});
const p = (time: string, direction: 'in' | 'out') => ({ time, direction });
const policy = DEFAULT_STAFF_ATTENDANCE_POLICY;

describe('paper and digital: the school chooses', () => {
  it('takes the sheet, the reader or both, and a correction by hand always', () => {
    expect(clockSourcesFor('paper')).toEqual(['sheet', 'manual']);
    expect(clockSourcesFor('digital')).toEqual(['device', 'api', 'manual']);
    expect(clockSourcesFor('both')).toEqual(['sheet', 'device', 'api', 'manual']);
    expect(checkClockIn({ source: 'device' }, { recording: 'paper' })).toEqual({
      ok: false,
      reason: 'source_not_used',
    });
    expect(checkClockIn({ source: 'sheet' }, { recording: 'digital' })).toMatchObject({
      ok: false,
    });
    expect(checkClockIn({ source: 'manual' }, { recording: 'digital' })).toEqual({
      ok: false,
      reason: 'reason_required',
    });
    expect(
      checkClockIn({ source: 'manual', reason: 'Badge dimenticato' }, { recording: 'paper' }),
    ).toEqual({ ok: true });
  });

  it('reads unknown stored values as the default', () => {
    expect(clockRecordingOf('carrier-pigeon')).toBe('both');
    expect(clockRecordingOf('paper')).toBe('paper');
    expect(knownClosureKinds(['vacation', 'nope', 'local_holiday'])).toEqual([
      'local_holiday',
      'vacation',
    ]);
  });
});

describe('the service timetable', () => {
  it('refuses blocks that end before they start or overlap another in force', () => {
    expect(checkScheduleBlock(block({ endsAt: '07:00' }), [])).toMatchObject({
      reason: 'ends_before_start',
    });
    expect(checkScheduleBlock(block({ validTo: '2026-08-01' }), [])).toMatchObject({
      reason: 'ends_before_valid',
    });
    expect(checkScheduleBlock(block({ startsAt: '13:00', endsAt: '16:00' }), [block()])).toEqual({
      ok: false,
      reason: 'overlaps',
    });
    // An afternoon return after the shift, another weekday, a period already over: fine.
    const ret = block({ kind: 'return', startsAt: '14:30', endsAt: '17:30' });
    expect(checkScheduleBlock(ret, [block()])).toEqual({ ok: true });
    expect(checkScheduleBlock(block({ weekday: 3 }), [block()])).toEqual({ ok: true });
    expect(
      checkScheduleBlock(block({ validFrom: '2027-01-01' }), [block({ validTo: '2026-12-31' })]),
    ).toEqual({ ok: true });
  });

  it('applies the blocks of the weekday in force, by start', () => {
    const ret = block({ kind: 'return', startsAt: '14:30', endsAt: '17:30' });
    // 2026-11-10 is a Tuesday.
    expect(scheduleOn([ret, block(), block({ weekday: 3 })], '2026-11-10')).toEqual([block(), ret]);
    expect(scheduleOn([block({ validTo: '2026-10-31' })], '2026-11-10')).toEqual([]);
  });
});

describe('the day of a person', () => {
  it('nets the day: late but stayed longer owes nothing, lateness is shown', () => {
    const d = attendanceDay(
      { date: '2026-11-10', blocks: [morning], punches: [p('07:40', 'in'), p('14:52', 'out')] },
      policy,
    );
    expect(d).toMatchObject({
      status: 'worked',
      expectedMinutes: 432,
      workedMinutes: 432,
      lateMinutes: 10,
      owedMinutes: 0,
      overtimeMinutes: 0,
    });
  });

  it('owes a shortfall beyond the tolerance and credits overtime from the minimum, in blocks', () => {
    const late = {
      date: '2026-11-10',
      blocks: [morning],
      punches: [p('07:38', 'in'), p('14:42', 'out')],
    };
    expect(attendanceDay(late, policy).owedMinutes).toBe(8);
    expect(attendanceDay(late, { ...policy, toleranceMinutes: 10 }).owedMinutes).toBe(0);
    const longer = { ...late, punches: [p('07:30', 'in'), p('15:29', 'out')] }; // 47 more
    expect(attendanceDay(longer, policy).overtimeMinutes).toBe(47);
    expect(attendanceDay(longer, { ...policy, overtimeBlockMinutes: 15 }).overtimeMinutes).toBe(45);
    expect(attendanceDay(longer, { ...policy, overtimeMinimumMinutes: 60 }).overtimeMinutes).toBe(
      0,
    );
  });

  it('counts a shift and an afternoon return, with the pause between', () => {
    const d = attendanceDay(
      {
        date: '2026-11-10',
        blocks: [
          { startsAt: '08:00', endsAt: '14:00' },
          { startsAt: '14:30', endsAt: '17:30' },
        ],
        punches: [p('08:00', 'in'), p('14:00', 'out'), p('14:45', 'in'), p('17:30', 'out')],
      },
      policy,
    );
    expect(d).toMatchObject({
      expectedMinutes: 540,
      workedMinutes: 525,
      lateMinutes: 15,
      owedMinutes: 15,
    });
  });

  it('flags a missing exit and a working day without clock-ins, owing nothing on its own', () => {
    const base = { date: '2026-11-10', blocks: [morning] };
    expect(attendanceDay({ ...base, punches: [p('07:30', 'in')] }, policy)).toMatchObject({
      status: 'unpaired',
      owedMinutes: 0,
    });
    expect(attendanceDay({ ...base, punches: [] }, policy)).toMatchObject({
      status: 'missing',
      owedMinutes: 0,
    });
  });

  it('asks nothing on an absence, a national holiday or a closure that is a day off', () => {
    expect(
      attendanceDay({ date: '2026-11-10', blocks: [morning], punches: [], absent: true }),
    ).toMatchObject({ status: 'absent', expectedMinutes: 0, owedMinutes: 0 });
    // 8 December, Immacolata: whatever is worked is overtime.
    expect(
      attendanceDay({
        date: '2026-12-08',
        blocks: [morning],
        punches: [p('09:00', 'in'), p('11:00', 'out')],
      }),
    ).toMatchObject({ status: 'worked', expectedMinutes: 0, overtimeMinutes: 120 });
    expect(
      attendanceDay({
        date: '2026-11-10',
        blocks: [morning],
        punches: [],
        closure: 'local_holiday',
      }),
    ).toMatchObject({ status: 'off', expectedMinutes: 0 });
  });

  it('owes the hours of a closure that the school does not count as a day off', () => {
    const closed = {
      date: '2026-12-24',
      blocks: [morning],
      punches: [],
      closure: 'school_closure' as const,
    };
    expect(attendanceDay(closed, policy)).toMatchObject({ status: 'closed', owedMinutes: 432 });
    expect(
      attendanceDay(closed, { ...policy, offClosureKinds: ['local_holiday', 'school_closure'] }),
    ).toMatchObject({ status: 'off', owedMinutes: 0 });
  });

  it('takes the rest granted from the hours due', () => {
    const d = attendanceDay({
      date: '2026-11-10',
      blocks: [morning],
      punches: [p('09:30', 'in'), p('14:42', 'out')],
      restMinutes: 120,
    });
    expect(d).toMatchObject({ expectedMinutes: 312, workedMinutes: 312, owedMinutes: 0 });
  });

  it('leaves today and the days ahead uncomputed', () => {
    expect(
      attendanceDay({ date: '2026-11-10', blocks: [morning], punches: [] }, policy, '2026-11-10')
        .status,
    ).toBe('future');
  });
});

describe('the month', () => {
  it('sums the days and counts the anomalies', () => {
    const days = [
      attendanceDay({ date: '2026-11-10', blocks: [morning], punches: [] }),
      attendanceDay({
        date: '2026-11-11',
        blocks: [morning],
        punches: [p('07:30', 'in'), p('15:42', 'out')],
      }),
    ];
    expect(attendanceTotals(days)).toEqual({
      expectedMinutes: 864,
      workedMinutes: 492,
      lateMinutes: 0,
      owedMinutes: 0,
      overtimeMinutes: 60,
      anomalies: 1,
    });
  });

  it('knows its days', () => {
    expect(daysOfMonth('2028-02')).toHaveLength(29);
    expect(lastDayOfMonth('2026-11')).toBe('2026-11-30');
  });

  it('closes only once over and clear', () => {
    expect(checkMonthClosing('2026-11', { anomalies: 0 }, '2026-11-30')).toEqual({
      ok: false,
      reason: 'month_not_over',
    });
    expect(checkMonthClosing('2026-10', { anomalies: 2 }, '2026-11-08')).toEqual({
      ok: false,
      reason: 'anomalies_open',
    });
    expect(checkMonthClosing('2026-10', { anomalies: 0 }, '2026-11-08')).toEqual({ ok: true });
  });
});

describe('rest from the overtime credit', () => {
  it('may not exceed the credit, counting what is pending', () => {
    expect(checkRestRequest(60, 120)).toEqual({ ok: true });
    expect(checkRestRequest(60, 120, 90)).toEqual({ ok: false, reason: 'not_enough_credit' });
    expect(checkRestRequest(0, 120)).toEqual({ ok: false, reason: 'minutes_not_positive' });
  });
});

describe('the file of a badge reader', () => {
  it('reads badge, date, time and direction, skipping the header', () => {
    const text = [
      'badge;data;ora;verso',
      '0042;03/11/2026;07:28;E',
      '0042;2026-11-03;14:45:10;U',
      '0043;03/11/2026 07:55;IN',
    ].join('\n');
    expect(parseClockFile(text)).toEqual({
      rows: [
        { line: 2, badge: '0042', date: '2026-11-03', time: '07:28', direction: 'in' },
        { line: 3, badge: '0042', date: '2026-11-03', time: '14:45', direction: 'out' },
        { line: 4, badge: '0043', date: '2026-11-03', time: '07:55', direction: 'in' },
      ],
      errors: [],
    });
  });

  it('reports the lines it cannot read, never guessing', () => {
    const text = [
      '0042;31/02/2026;07:28;E',
      '0042;03/11/2026;25:00;E',
      '0042;03/11/2026;07:28;X',
      '0042',
    ].join('\n');
    expect(parseClockFile(text).errors).toEqual([
      { line: 1, reason: 'bad_date' },
      { line: 2, reason: 'bad_time' },
      { line: 3, reason: 'bad_direction' },
      { line: 4, reason: 'too_few_fields' },
    ]);
  });
});
