import { describe, expect, it } from 'vitest';
import {
  checkSportLevels,
  checkSportMotive,
  DEFAULT_SPORT_LEVELS,
  DEFAULT_STUDENT_ATHLETE_OPTIONS,
  isSportLevelOf,
  sportMotivesOffered,
  suggestsDerogation,
} from './student-athletes';

describe('checkSportLevels', () => {
  it('accepts the starting list and trims what the school writes', () => {
    expect(checkSportLevels(DEFAULT_SPORT_LEVELS)).toEqual({
      ok: true,
      levels: [...DEFAULT_SPORT_LEVELS],
    });
    expect(checkSportLevels(['  Nazionale ', ''])).toEqual({ ok: true, levels: ['Nazionale'] });
  });

  it('refuses an empty list, a too long one and repeats', () => {
    expect(checkSportLevels([' '])).toEqual({ ok: false, reason: 'no_sport_levels' });
    expect(checkSportLevels(Array.from({ length: 21 }, (_, i) => `L${i}`))).toEqual({
      ok: false,
      reason: 'too_many_sport_levels',
    });
    expect(checkSportLevels(['Serie A', 'serie  a'])).toEqual({
      ok: false,
      reason: 'duplicate_sport_level',
    });
  });
});

describe('isSportLevelOf', () => {
  it('finds a level of the list, case aside', () => {
    expect(isSportLevelOf('serie a', ['Serie A'])).toBe(true);
    expect(isSportLevelOf('Regionale', ['Serie A'])).toBe(false);
  });
});

describe('checkSportMotive', () => {
  const requires = { sportMotiveRequiresAthlete: true };

  it('lets any justification without a motive through', () => {
    expect(checkSportMotive({ motive: null, athlete: false, options: requires })).toEqual({
      ok: true,
    });
  });

  it('keeps the sporting motive to recognised student-athletes, if the school says so', () => {
    expect(
      checkSportMotive({ motive: 'sport_competition', athlete: false, options: requires }),
    ).toEqual({ ok: false, reason: 'not_student_athlete' });
    expect(
      checkSportMotive({ motive: 'sport_training', athlete: true, options: requires }),
    ).toEqual({ ok: true });
    expect(
      checkSportMotive({
        motive: 'sport_competition',
        athlete: false,
        options: { sportMotiveRequiresAthlete: false },
      }),
    ).toEqual({ ok: true });
  });
});

describe('suggestsDerogation', () => {
  it('proposes the derogation for a competition by default, never without a motive', () => {
    expect(suggestsDerogation('sport_competition', DEFAULT_STUDENT_ATHLETE_OPTIONS)).toBe(true);
    expect(suggestsDerogation('sport_training', DEFAULT_STUDENT_ATHLETE_OPTIONS)).toBe(false);
    expect(suggestsDerogation(null, DEFAULT_STUDENT_ATHLETE_OPTIONS)).toBe(false);
  });

  it('follows the motives the school chose', () => {
    expect(suggestsDerogation('sport_training', { derogationMotives: ['sport_training'] })).toBe(
      true,
    );
    expect(suggestsDerogation('sport_competition', { derogationMotives: [] })).toBe(false);
  });
});

describe('sportMotivesOffered', () => {
  it('offers the sporting motives to a recognised student-athlete only, by default', () => {
    const options = DEFAULT_STUDENT_ATHLETE_OPTIONS;
    expect(sportMotivesOffered({ athlete: true, options })).toEqual([
      'sport_competition',
      'sport_training',
    ]);
    expect(sportMotivesOffered({ athlete: false, options })).toEqual([]);
  });

  it('offers them to anyone when the school opens the motive', () => {
    const options = { sportMotiveRequiresAthlete: false };
    expect(sportMotivesOffered({ athlete: false, options })).toEqual([
      'sport_competition',
      'sport_training',
    ]);
  });
});
