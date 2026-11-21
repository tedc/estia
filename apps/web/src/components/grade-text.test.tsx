import type { Agenda } from '@registro/contracts';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { addDays, gradeDetail, mondayOf, parseEuro, todayIso } from '@/lib/format';
import { AgendaWeek } from './agenda-week';
import { EuroField, euroError } from './euro-field';
import { GradeChip } from './ui';

const grade = {
  written: '7-',
  spoken: 'sette meno',
  kind: 'oral',
  date: '2026-11-16',
  comment: 'Esposizione chiara',
  cancellation: null,
};

describe('grade details as text (A11Y-11)', () => {
  it('says the grade aloud with kind, date, teacher and comment', () => {
    expect(gradeDetail(grade)).toBe('sette meno, orale del 16/11/2026: Esposizione chiara');
    expect(gradeDetail({ ...grade, comment: null }, 'Prof. Rossi')).toBe(
      'sette meno, orale del 16/11/2026, Prof. Rossi',
    );
    // An older server without `spoken`: the grade as written.
    expect(gradeDetail({ ...grade, spoken: undefined })).toContain('7-, orale');
  });

  it('puts the details inside the grade, not only in the tooltip', () => {
    const html = renderToStaticMarkup(
      <GradeChip written="7-" value={6.75} detail={gradeDetail(grade)} title="solo in più" />,
    );
    expect(html).toContain('<span aria-hidden="true">7-</span>');
    expect(html).toContain(
      '<span class="sr-only">sette meno, orale del 16/11/2026: Esposizione chiara</span>',
    );
  });
});

describe('amounts in euro (A11Y-10)', () => {
  it('reads «1.234,50» as 123450 cents', () => {
    expect(parseEuro('1.234,50')).toBe(123_450);
    expect(euroError('1.234,50')).toBeNull();
  });

  it('says what is wrong with an amount, and when it is missing', () => {
    expect(euroError('dodici')).toMatch(/per esempio 12,50/);
    expect(euroError('0')).toMatch(/più di zero/);
    expect(euroError('', { required: true })).toMatch(/Scrivi l’importo/);
    expect(euroError('')).toBeNull();
  });

  it('links the help and the error to the field', () => {
    const html = renderToStaticMarkup(
      <EuroField label="Importo in euro" name="amount" error="Importo non valido" />,
    );
    const describedBy = /aria-describedby="([^"]+)"/.exec(html)?.[1]?.split(' ') ?? [];
    expect(describedBy).toHaveLength(2);
    for (const id of describedBy) expect(html).toContain(`id="${id}"`);
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('in euro, per esempio 12,50');
  });
});

describe('AgendaWeek (A11Y-11)', () => {
  const monday = mondayOf(todayIso());
  const agenda = {
    assessments: [
      {
        id: 'asm_1',
        date: addDays(monday, 2),
        kind: 'written',
        subjectId: 'sub_1',
        description: 'Arte greca',
        cancellation: null,
        papersReleasedAt: null,
      },
    ],
    assignments: [],
  } as unknown as Agenda;
  const html = renderToStaticMarkup(
    <AgendaWeek monday={monday} sources={[{ agenda }]} subjectName={() => 'Storia dell’arte'} />,
  );

  it('puts each event inside the section of its day', () => {
    const sections = html.split('<section').slice(1);
    expect(sections).toHaveLength(5);
    expect(sections[2]).toContain('Storia dell’arte');
    expect(sections[0]).not.toContain('Storia dell’arte');
    for (const s of sections) expect(s).toMatch(/aria-labelledby="[^"]+"/);
  });

  it('says when a day is empty and which day is today', () => {
    expect(html).toContain('Niente in programma');
    const wd = new Date(`${todayIso()}T12:00:00Z`).getUTCDay();
    if (wd >= 1 && wd <= 5) expect(html).toContain(', oggi');
  });
});
