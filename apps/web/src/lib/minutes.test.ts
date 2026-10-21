import { describe, expect, it } from 'vitest';
import { minutesText, splitMinutes } from './minutes';

const agenda = [
  { id: 'a', position: 1, title: 'Lettura del verbale precedente' },
  { id: 'b', position: 2, title: 'Andamento didattico' },
  { id: 'c', position: 3, title: 'Varie ed eventuali' },
];

describe('minutes point by point', () => {
  it('writes only the points with text, in agenda order, and reads them back', () => {
    const text = minutesText(agenda, { b: 'Andamento regolare.', a: 'Approvato.', c: '  ' });
    expect(text).toBe(
      '## 1. Lettura del verbale precedente\n\nApprovato.\n\n## 2. Andamento didattico\n\nAndamento regolare.',
    );
    expect(splitMinutes(text, agenda)).toEqual({ a: 'Approvato.', b: 'Andamento regolare.' });
  });

  it('puts minutes without headings in the first point', () => {
    expect(splitMinutes('Verbale scritto altrove.', agenda)).toEqual({
      a: 'Verbale scritto altrove.',
    });
  });

  it('keeps the text of a point that is no longer on the agenda', () => {
    expect(splitMinutes('## 9. Punto tolto\n\nTesto', agenda)).toEqual({ a: 'Testo' });
  });
});
