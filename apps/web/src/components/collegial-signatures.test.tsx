import type { CollegialSignatures } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { attendanceSourceText } from '@/app/(app)/organi/sedute/[id]/attendance-sheet';
import { signaturesStatusText } from './collegial-signatures';

const view = (over: Partial<CollegialSignatures> = {}): CollegialSignatures => ({
  channel: 'both',
  progress: { where: null, at: null, askInRegister: true, signOnPaper: true, signed: 0, of: 2 },
  slots: [],
  paper: null,
  ...over,
});

describe('signaturesStatusText', () => {
  it('says where the act is signed, or how it is still to be signed', () => {
    expect(signaturesStatusText(view())).toBe('Da firmare nel registro o su carta');
    expect(signaturesStatusText(view({ channel: 'paper' }))).toBe('Da stampare e firmare su carta');
    expect(signaturesStatusText(view({ channel: 'register' }))).toBe('Da firmare nel registro');
    expect(
      signaturesStatusText(
        view({
          progress: {
            where: 'paper',
            at: '2026-11-08T10:00:00.000Z',
            askInRegister: false,
            signOnPaper: false,
            signed: 0,
            of: 2,
          },
          paper: {
            id: 'mnp_1',
            recordedAt: '2026-11-08T10:00:00.000Z',
            recordedBy: 'usr_1',
            signedOn: '2026-11-07',
          },
        }),
      ),
    ).toBe('Firmato su carta il 07/11/2026');
  });
});

describe('attendanceSourceText', () => {
  const row = {
    attendanceId: 'att_1',
    userId: 'usr_1',
    displayName: 'Prof. Rossi',
    role: 'teacher' as const,
    present: true,
    justified: false,
    source: 'self',
    recordedAt: '2026-11-08T14:02:00.000Z',
  };

  it('says how an attendance was taken, and when', () => {
    expect(attendanceSourceText(row)).toBe('segnato da sé alle 15:02');
    expect(attendanceSourceText({ ...row, source: 'sheet', recordedAt: null })).toBe(
      'dal foglio firmato',
    );
    expect(attendanceSourceText({ ...row, present: null })).toBeNull();
  });
});
