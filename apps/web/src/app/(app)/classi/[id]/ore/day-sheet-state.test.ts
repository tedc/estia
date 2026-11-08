import type { DaySheetHour } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { paperText, stateOf } from './day-sheet-state';

const hour = (over: Partial<DaySheetHour>): DaySheetHour => ({
  slot: 2,
  subjectId: 'sbj_1',
  teacherId: 'usr_1',
  lessonId: null,
  topic: null,
  inTimetable: true,
  registerSignedAt: null,
  paperSignature: null,
  progress: { where: null, at: null, askInRegister: true, signOnPaper: true },
  ...over,
});

describe('the state of an hour on the day sheet (HYB-11)', () => {
  it('says where it was signed, the register first', () => {
    const at = '2026-11-08T09:00:00.000Z';
    expect(
      stateOf(
        hour({
          registerSignedAt: at,
          paperSignature: { id: 'lps_1', recordedAt: at, recordedBy: 'usr_2' },
          progress: { where: 'register', at, askInRegister: false, signOnPaper: false },
        }),
      ),
    ).toEqual({ text: 'firmato nel registro il 08/11/2026', tone: 'green' });
    expect(
      stateOf(
        hour({
          paperSignature: { id: 'lps_1', recordedAt: at, recordedBy: 'usr_2' },
          progress: { where: 'paper', at, askInRegister: false, signOnPaper: false },
        }),
      ),
    ).toEqual({ text: paperText(at), tone: 'green' });
    expect(paperText(at)).toBe('firmata sul foglio, registrata il 08/11/2026');
  });

  it('marks an hour to sign in amber', () => {
    expect(stateOf(hour({}))).toEqual({ text: 'da firmare', tone: 'amber' });
  });
});
