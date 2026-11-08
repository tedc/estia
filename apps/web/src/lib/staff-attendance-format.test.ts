import {
  ATTENDANCE_DAY_STATUSES,
  CLOCK_RECORDINGS,
  CLOCK_SOURCES,
  REST_REQUEST_STATUSES,
  SCHEDULE_KINDS,
} from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import {
  ATTENDANCE_DAY_LABELS,
  CLOCK_RECORDING_LABELS,
  CLOCK_SOURCE_LABELS,
  formatSignedMinutes,
  monthLabel,
  previousMonth,
  REST_REQUEST_STATUS_LABELS,
  SCHEDULE_KIND_LABELS,
} from './format';

describe('presence of the personnel (PERS-13)', () => {
  it('names every value the API sends', () => {
    for (const [values, labels] of [
      [CLOCK_RECORDINGS, CLOCK_RECORDING_LABELS],
      [CLOCK_SOURCES, CLOCK_SOURCE_LABELS],
      [SCHEDULE_KINDS, SCHEDULE_KIND_LABELS],
      [ATTENDANCE_DAY_STATUSES, ATTENDANCE_DAY_LABELS],
      [REST_REQUEST_STATUSES, REST_REQUEST_STATUS_LABELS],
    ] as const)
      for (const v of values) expect(labels[v], v).toBeTruthy();
  });

  it('writes months and balances the Italian way', () => {
    expect(monthLabel('2026-10')).toBe('ottobre 2026');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(previousMonth('2026-11')).toBe('2026-10');
    expect(formatSignedMinutes(-90)).toBe('−1 h 30 min');
    expect(formatSignedMinutes(45)).toBe('+45 min');
  });
});
