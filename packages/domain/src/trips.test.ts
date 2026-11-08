import { describe, expect, it } from 'vitest';
import {
  checkTrip,
  checkTripApproval,
  classAwayOnTrip,
  extraCompanionsForDisability,
  requiredCompanions,
  tripSlotsOn,
} from './trips';

const year = { startsOn: '2026-09-01', endsOn: '2027-08-31' };

describe('checkTrip', () => {
  it('takes hours only within one day, dates in order inside the year', () => {
    const day = { startsOn: '2026-11-05', endsOn: '2026-11-05', fromSlot: 2, toSlot: 5 };
    expect(checkTrip(day, year)).toEqual({ ok: true });
    expect(checkTrip({ ...day, endsOn: '2026-11-07' }, year)).toMatchObject({
      reason: 'slots_invalid',
    });
    expect(checkTrip({ ...day, fromSlot: 5, toSlot: 2 }, year)).toMatchObject({
      reason: 'slots_invalid',
    });
    expect(checkTrip({ ...day, toSlot: null }, year)).toMatchObject({ reason: 'slots_invalid' });
    expect(
      checkTrip(
        { startsOn: '2027-03-01', endsOn: '2027-03-05', fromSlot: null, toSlot: null },
        year,
      ),
    ).toEqual({ ok: true });
    expect(checkTrip({ ...day, endsOn: '2026-11-04' }, year)).toMatchObject({
      reason: 'dates_out_of_order',
    });
    expect(
      checkTrip(
        { startsOn: '2027-09-01', endsOn: '2027-09-02', fromSlot: null, toSlot: null },
        year,
      ),
    ).toMatchObject({ reason: 'outside_school_year' });
  });
});

describe('requiredCompanions and approval', () => {
  it('wants one companion every so many students, at least one', () => {
    expect(requiredCompanions(0)).toBe(0);
    expect(requiredCompanions(1)).toBe(1);
    expect(requiredCompanions(15)).toBe(1);
    expect(requiredCompanions(16)).toBe(2);
    expect(requiredCompanions(16, 10)).toBe(2);
    expect(requiredCompanions(21, 10)).toBe(3);
    expect(
      checkTripApproval({
        authorised: 16,
        companions: 1,
        studentsPerCompanion: 15,
        disabilityCompanionRatio: 1,
      }),
    ).toMatchObject({
      reason: 'not_enough_companions',
    });
    expect(
      checkTripApproval({
        authorised: 0,
        companions: 2,
        studentsPerCompanion: 15,
        disabilityCompanionRatio: 1,
      }),
    ).toMatchObject({
      reason: 'no_authorised_participants',
    });
    expect(
      checkTripApproval({
        authorised: 16,
        companions: 2,
        studentsPerCompanion: 15,
        disabilityCompanionRatio: 1,
      }),
    ).toEqual({
      ok: true,
    });
  });
});

describe('tripSlotsOn', () => {
  it('is the whole day of a multi-day trip, the hours of an outing', () => {
    const trip = { startsOn: '2027-03-01', endsOn: '2027-03-03', fromSlot: null, toSlot: null };
    expect(tripSlotsOn(trip, '2027-03-02')).toEqual({ fromSlot: 1, toSlot: 12 });
    expect(tripSlotsOn(trip, '2027-03-04')).toBeNull();
    expect(
      tripSlotsOn(
        { startsOn: '2026-11-05', endsOn: '2026-11-05', fromSlot: 2, toSlot: 4 },
        '2026-11-05',
      ),
    ).toEqual({ fromSlot: 2, toSlot: 4 });
  });
});

describe('classAwayOnTrip', () => {
  it('counts the class away from the school share of its students on the trip', () => {
    expect(classAwayOnTrip(20, 20, 100)).toBe(true);
    expect(classAwayOnTrip(20, 19, 100)).toBe(false);
    expect(classAwayOnTrip(20, 15, 75)).toBe(true);
    expect(classAwayOnTrip(20, 0, 1)).toBe(false);
    expect(classAwayOnTrip(0, 0, 100)).toBe(false);
  });
});

describe('companions for participants with a disability', () => {
  it('asks one more companion for each participant with a PEI', () => {
    const draft = {
      authorised: 10,
      companions: 1,
      studentsPerCompanion: 15,
      disabilityCompanionRatio: 1,
    };
    expect(checkTripApproval(draft)).toEqual({ ok: true });
    expect(checkTripApproval({ ...draft, withDisability: 1 })).toEqual({
      ok: false,
      reason: 'extra_companion_required',
    });
    expect(checkTripApproval({ ...draft, companions: 2, withDisability: 1 })).toEqual({ ok: true });
  });

  it('follows the ratio the school chose, or adds none', () => {
    const draft = { authorised: 10, companions: 2, studentsPerCompanion: 15, withDisability: 3 };
    expect(checkTripApproval({ ...draft, disabilityCompanionRatio: 1 })).toEqual({
      ok: false,
      reason: 'extra_companion_required',
    });
    expect(checkTripApproval({ ...draft, disabilityCompanionRatio: 3 })).toEqual({ ok: true });
    expect(checkTripApproval({ ...draft, disabilityCompanionRatio: 2 })).toMatchObject({
      reason: 'extra_companion_required',
    });
    expect(checkTripApproval({ ...draft, companions: 1, disabilityCompanionRatio: null })).toEqual({
      ok: true,
    });
  });

  it('counts the extra companions', () => {
    expect(extraCompanionsForDisability(0, 1)).toBe(0);
    expect(extraCompanionsForDisability(3, 1)).toBe(3);
    expect(extraCompanionsForDisability(3, 2)).toBe(2);
    expect(extraCompanionsForDisability(5, null)).toBe(0);
  });
});
