import { describe, expect, it } from 'vitest';
import {
  classLabel,
  initialSchoolLevel,
  isValidClassYear,
  LEGACY_SCHOOL_LEVEL,
  SCHOOL_LEVEL_YEARS,
} from './school-levels';
import { SCHOOL_LEVELS } from './vocabulary';

describe('school levels', () => {
  it('gives every level of the vocabulary its years', () => {
    expect(Object.keys(SCHOOL_LEVEL_YEARS).sort()).toEqual([...SCHOOL_LEVELS].sort());
  });

  it('keeps the superiori as they were: 1 to 5', () => {
    expect(LEGACY_SCHOOL_LEVEL).toBe('secondaria_secondo_grado');
    for (const l of [1, 2, 3, 4, 5]) {
      expect(isValidClassYear('secondaria_secondo_grado', l)).toBe(true);
    }
    expect(isValidClassYear('secondaria_secondo_grado', 0)).toBe(false);
    expect(isValidClassYear('secondaria_secondo_grado', 6)).toBe(false);
    expect(isValidClassYear('secondaria_secondo_grado', null)).toBe(false);
  });

  it('has three years in the media and five in the primaria', () => {
    expect(isValidClassYear('secondaria_primo_grado', 3)).toBe(true);
    expect(isValidClassYear('secondaria_primo_grado', 4)).toBe(false);
    expect(isValidClassYear('primaria', 5)).toBe(true);
    expect(isValidClassYear('primaria', 2.5)).toBe(false);
  });

  it('wants no year for a section of the infanzia, and only there', () => {
    expect(isValidClassYear('infanzia', null)).toBe(true);
    expect(isValidClassYear('infanzia', 1)).toBe(false);
    expect(isValidClassYear('primaria', null)).toBe(false);
  });

  it('counts periods and levels in the CPIA and the adult courses', () => {
    expect(isValidClassYear('cpia_alfabetizzazione', 2)).toBe(true);
    expect(isValidClassYear('cpia_alfabetizzazione', 3)).toBe(false);
    expect(isValidClassYear('cpia_primo_livello', 2)).toBe(true);
    expect(isValidClassYear('adulti_secondo_livello', 3)).toBe(true);
    expect(isValidClassYear('adulti_secondo_livello', 4)).toBe(false);
  });

  it('takes the level of a new class from the plesso, then from the school', () => {
    expect(initialSchoolLevel({ campusLevel: 'primaria', schoolLevels: ['infanzia'] })).toBe(
      'primaria',
    );
    expect(initialSchoolLevel({ campusLevel: null, schoolLevels: ['primaria', 'primaria'] })).toBe(
      'primaria',
    );
    expect(initialSchoolLevel({ campusLevel: null, schoolLevels: [] })).toBe(
      'secondaria_secondo_grado',
    );
  });

  it('names a class by year and section, a section of the infanzia by its name', () => {
    expect(classLabel({ level: 4, section: 'B' })).toBe('4ª B');
    expect(classLabel({ level: null, section: 'Girasoli' })).toBe('Sezione Girasoli');
  });

  it('lets the office choose in a school with several levels', () => {
    expect(
      initialSchoolLevel({
        campusLevel: null,
        schoolLevels: ['primaria', 'secondaria_primo_grado'],
      }),
    ).toBeNull();
  });
});
