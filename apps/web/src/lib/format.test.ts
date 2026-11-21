import {
  CAMPUS_PUBLISH_RULES,
  CAP_VERDICTS,
  CLASS_PUBLISH_RULES,
  PEOPLE_PUBLISH_RULES,
  PUSH_DETAILS,
  SCHOOL_PUBLISH_RULES,
  TEXTBOOK_FORMATS,
} from '@registro/contracts';
import { describe, expect, it } from 'vitest';
import {
  CAP_VERDICT_LABELS,
  navCountText,
  noteLabel,
  PUBLISH_RULE_LABELS,
  PUSH_DETAIL_LABELS,
  parseEuro,
  recentAttendanceText,
  TEXTBOOK_FORMAT_LABELS,
  validityStatusText,
} from './format';

describe('PUSH_DETAIL_LABELS', () => {
  it('names every choice of the school for the text of a push, and nothing else', () => {
    expect(Object.keys(PUSH_DETAIL_LABELS)).toEqual([...PUSH_DETAILS]);
  });
});

describe('PUBLISH_RULE_LABELS', () => {
  it('names every rule the presidenza can choose for who publishes', () => {
    const rules = new Set([
      ...SCHOOL_PUBLISH_RULES,
      ...CAMPUS_PUBLISH_RULES,
      ...CLASS_PUBLISH_RULES,
      ...PEOPLE_PUBLISH_RULES,
    ]);
    for (const rule of rules) expect(PUBLISH_RULE_LABELS[rule]).toBeTruthy();
  });
});

describe('noteLabel', () => {
  it("names a note by the school's category, or by its kind without one", () => {
    expect(noteLabel({ kind: 'didactic', category: { label: 'Nota di merito' } })).toBe(
      'Nota di merito',
    );
    expect(noteLabel({ kind: 'disciplinary', category: null })).toBe('Disciplinare');
    expect(noteLabel({ kind: 'unknown_kind', category: null })).toBe('unknown_kind');
  });
});

describe('parseEuro', () => {
  it('reads amounts written the Italian way', () => {
    expect(parseEuro('1.234,56')).toBe(123_456);
    expect(parseEuro('€ 80')).toBe(8000);
    expect(parseEuro('17,5')).toBe(1750);
    expect(parseEuro('1234.5')).toBe(123_450);
    expect(parseEuro('-500')).toBe(-50_000);
  });

  it('refuses what is not an amount', () => {
    expect(parseEuro('')).toBeNull();
    expect(parseEuro('dieci')).toBeNull();
    expect(parseEuro('1,234')).toBeNull();
  });
});

describe('textbook labels (TXT-1)', () => {
  it('names every format of a book and every verdict against the cap', () => {
    for (const f of TEXTBOOK_FORMATS) expect(TEXTBOOK_FORMAT_LABELS[f]).toBeTruthy();
    for (const v of CAP_VERDICTS) expect(CAP_VERDICT_LABELS[v]?.[0]).toBeTruthy();
  });
});

describe('information not only in colour (A11Y-12)', () => {
  it('writes the state of the absence limit', () => {
    expect(validityStatusText({ status: 'at_risk', remainingMinutes: 720 })).toBe(
      'A rischio: restano 12 h',
    );
    expect(validityStatusText({ status: 'over_limit', remainingMinutes: 0 })).toBe(
      'Limite superato: serve una deroga del consiglio',
    );
    expect(validityStatusText({ status: 'ok', remainingMinutes: 3000 })).toBeNull();
    expect(validityStatusText({ status: 'unknown', remainingMinutes: null })).toBeNull();
  });

  it('says the strip of the last days in words, absences and timed entries apart', () => {
    expect(recentAttendanceText(3, 2, 30)).toBe(
      '3 assenze, 2 entrate o uscite fuori orario negli ultimi 30 giorni',
    );
    expect(recentAttendanceText(1, 1, 30)).toBe(
      '1 assenza, 1 entrata o uscita fuori orario negli ultimi 30 giorni',
    );
  });

  it('says what the number in the menu counts', () => {
    expect(navCountText(3, ['cosa da fare', 'cose da fare'])).toBe(', 3 cose da fare');
    expect(navCountText(1, ['classe', 'classi'])).toBe(', 1 classe');
    expect(navCountText(12, ['classe', 'classi'])).toBe(', 12 classi');
  });
});
