import type { CoverSheet, CoverSheetHour } from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import { changeText, coverText, hourText, sheetSections, sheetText } from './cover-sheet-text';

const hour = (over: Partial<CoverSheetHour>): CoverSheetHour => ({
  teachingId: 'tch_1',
  classGroupId: 'cls_1',
  className: '4ª B',
  room: null,
  slot: 2,
  startsAt: '09:00',
  endsAt: '10:00',
  when: 'later',
  status: 'uncovered',
  substituteName: null,
  supervision: null,
  ...over,
});

describe('the day’s cover sheet as it reads', () => {
  it('puts the hours going on first, those to come next, the past ones last', () => {
    const sections = sheetSections([
      hour({ slot: 1, when: 'past' }),
      hour({ slot: 2, when: 'now' }),
      hour({ slot: 3, when: 'later' }),
      hour({ slot: 4, when: null }),
    ]);
    expect(sections.now.map((h) => h.slot)).toEqual([2]);
    expect(sections.later.map((h) => h.slot)).toEqual([3, 4]);
    expect(sections.past.map((h) => h.slot)).toEqual([1]);
  });

  it('says who covers in words, not only with a colour', () => {
    expect(coverText(hour({}))).toBe('Da vigilare: nessuno ancora');
    expect(
      coverText(hour({ supervision: { id: 'cvg_1', name: 'Sig.ra Neri', mine: false, at: '' } })),
    ).toBe('Vigilata da Sig.ra Neri');
    expect(coverText(hour({ status: 'covered', substituteName: 'Prof. Galli' }))).toBe(
      'Arriva Prof. Galli',
    );
    expect(coverText(hour({ status: 'anticipation', substituteName: 'Prof. Galli' }))).toBe(
      'Anticipa Prof. Galli',
    );
    expect(hourText(hour({}))).toBe('2ª ora · 09:00–10:00');
    expect(hourText(hour({ startsAt: null, endsAt: null }))).toBe('2ª ora');
  });

  it('tells the front desk when the classes enter and leave', () => {
    const change = { classGroupId: 'cls_1', className: '4ª B', atSlot: 2, atTime: '09:00' };
    expect(changeText({ ...change, kind: 'late_entry' })).toBe('4ª B entra alle 09:00 (2ª ora)');
    expect(changeText({ ...change, kind: 'early_exit', atTime: null })).toBe(
      '4ª B esce (dopo la 2ª ora)',
    );
    expect(changeText({ ...change, kind: 'early_exit', atSlot: 0 })).toBe(
      '4ª B oggi non ha lezione',
    );
  });

  it('copies the sheet as text, with the plesso and the room', () => {
    const sheet: CoverSheet = {
      date: '2026-11-20',
      school: { name: 'Istituto di prova' },
      campus: { id: 'plx_1', name: 'Centrale' },
      campuses: [],
      generatedAt: '2026-11-20T08:00:00.000Z',
      canSupervise: false,
      hours: [hour({ room: 'Laboratorio' })],
      classChanges: [],
    };
    expect(sheetText(sheet, 'venerdì 20 novembre')).toBe(
      'Supplenze · venerdì 20 novembre · Plesso Centrale\n2ª ora · 09:00–10:00 · 4ª B (Laboratorio) → Da vigilare: nessuno ancora',
    );
  });
});
