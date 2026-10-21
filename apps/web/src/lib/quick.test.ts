import { describe, expect, it } from 'vitest';
import { parseQuick } from './quick';

const people = [
  { id: 'stu_1', givenName: 'Marco', familyName: 'Neri' },
  { id: 'stu_2', givenName: 'Sara', familyName: 'Gialli' },
  { id: 'stu_3', givenName: 'Giulia', familyName: 'Verdi' },
  { id: 'stu_4', givenName: 'Nicolò', familyName: 'Verdini' },
];

describe('parseQuick', () => {
  it('marks a student absent by family name', () => {
    expect(parseQuick('neri assente', people)).toEqual([
      { person: people[0], action: { kind: 'absent' } },
    ]);
  });

  it('reads a grade with its kind, and halves written with a dot', () => {
    const [command] = parseQuick('Sara 6.5 scritto', people);
    expect(command?.action).toEqual({ kind: 'grade', written: '6½', gradeKind: 'written' });
    expect(command?.person.id).toBe('stu_2');
  });

  it('defaults a grade to oral and keeps + and -', () => {
    expect(parseQuick('gialli 7-', people)[0]?.action).toEqual({
      kind: 'grade',
      written: '7-',
      gradeKind: 'oral',
    });
  });

  it('reads the clock of a late entry', () => {
    expect(parseQuick('neri entra 9.20', people)[0]?.action).toEqual({
      kind: 'late',
      clock: '09:20',
    });
  });

  it('offers every matching student, accents ignored', () => {
    expect(parseQuick('verd assente', people).map((c) => c.person.id)).toEqual(['stu_3', 'stu_4']);
    expect(parseQuick('nicolo assente', people).map((c) => c.person.id)).toEqual(['stu_4']);
  });

  it('needs both a name and an action', () => {
    expect(parseQuick('neri', people)).toEqual([]);
    expect(parseQuick('assente', people)).toEqual([]);
    expect(parseQuick('rossi assente', people)).toEqual([]);
  });
});
