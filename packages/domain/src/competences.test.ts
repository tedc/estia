import { describe, expect, it } from 'vitest';
import { checkCertificate, checkCompetenceModel, DM_9_2010_MODEL } from './competences';

const allBasic = Object.fromEntries(DM_9_2010_MODEL.axes.map((a) => [a.key, 'basic']));

describe('checkCompetenceModel', () => {
  it('accepts the default model and refuses broken ones', () => {
    expect(checkCompetenceModel(DM_9_2010_MODEL)).toEqual({ ok: true });
    expect(checkCompetenceModel({ ...DM_9_2010_MODEL, notReachedLevel: 'nessuno' })).toMatchObject({
      problem: 'not-reached level missing',
    });
    expect(checkCompetenceModel({ ...DM_9_2010_MODEL, axes: [] })).toMatchObject({
      problem: 'no axes',
    });
  });
});

describe('checkCertificate', () => {
  it('wants every axis with a level of the model and a motivation for «not reached»', () => {
    expect(
      checkCertificate(DM_9_2010_MODEL, { levelOfCourse: 2, levels: allBasic, motivations: {} }),
    ).toEqual({ ok: true });
    expect(
      checkCertificate(DM_9_2010_MODEL, { levelOfCourse: 3, levels: allBasic, motivations: {} }),
    ).toMatchObject({
      reason: 'wrong_year_of_course',
    });
    const { mathematics: _, ...partial } = allBasic;
    expect(
      checkCertificate(DM_9_2010_MODEL, { levelOfCourse: 2, levels: partial, motivations: {} }),
    ).toMatchObject({
      reason: 'axis_missing',
    });
    expect(
      checkCertificate(DM_9_2010_MODEL, {
        levelOfCourse: 2,
        levels: { ...allBasic, mathematics: 'eccellente' },
        motivations: {},
      }),
    ).toMatchObject({ reason: 'unknown_level' });
    expect(
      checkCertificate(DM_9_2010_MODEL, {
        levelOfCourse: 2,
        levels: { ...allBasic, mathematics: 'not_reached' },
        motivations: {},
      }),
    ).toMatchObject({ reason: 'motivation_required' });
  });
});
