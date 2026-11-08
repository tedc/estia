import { REPORT_HOUR_ROUNDINGS, REPORT_SOURCES } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { REPORT_HOUR_ROUNDING_LABELS, REPORT_SOURCE_LABELS } from './format';

describe('labels of the proposed reports (COMP-4)', () => {
  it('names every source a line can pay and every rounding the school can choose', () => {
    for (const s of REPORT_SOURCES) expect(REPORT_SOURCE_LABELS[s]).toBeTruthy();
    for (const r of REPORT_HOUR_ROUNDINGS) expect(REPORT_HOUR_ROUNDING_LABELS[r]).toBeTruthy();
  });
});
