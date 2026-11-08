import { describe, expect, it } from 'vitest';
import {
  assignmentStandsOn,
  DEFAULT_PUBLIC_ORGANIGRAM,
  publicOrganigram,
  schoolYearOn,
  staffAssignmentProblem,
} from './organization';

const year = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
const base = {
  kind: 'referent' as const,
  classGroupId: null,
  campusId: null,
  startsOn: '2026-09-01',
  endsOn: null,
  year,
};

describe('staffAssignmentProblem', () => {
  it('accepts a referent for the whole year', () => {
    expect(staffAssignmentProblem(base)).toBeNull();
  });

  it('wants the plesso of a site head and the class of a PCTO tutor', () => {
    expect(staffAssignmentProblem({ ...base, kind: 'site_head' })).toBe('campus_required');
    expect(staffAssignmentProblem({ ...base, kind: 'site_head', campusId: 'plx_1' })).toBeNull();
    expect(staffAssignmentProblem({ ...base, kind: 'pcto_tutor' })).toBe('class_required');
    expect(staffAssignmentProblem({ ...base, kind: 'pcto_tutor', classGroupId: 'cls_1' })).toBe(
      null,
    );
  });

  it('lets a work placement tutor name a class or not, and nobody else', () => {
    expect(staffAssignmentProblem({ ...base, kind: 'work_placement_tutor' })).toBeNull();
    expect(
      staffAssignmentProblem({ ...base, kind: 'work_placement_tutor', classGroupId: 'cls_1' }),
    ).toBeNull();
    expect(staffAssignmentProblem({ ...base, classGroupId: 'cls_1' })).toBe('class_not_allowed');
  });

  it('wants the dates in order and inside the school year', () => {
    expect(staffAssignmentProblem({ ...base, startsOn: '2026-10-01', endsOn: '2026-09-30' })).toBe(
      'dates_out_of_order',
    );
    expect(staffAssignmentProblem({ ...base, endsOn: '2026-09-01' })).toBeNull();
    expect(staffAssignmentProblem({ ...base, startsOn: '2026-08-31' })).toBe('outside_school_year');
    expect(staffAssignmentProblem({ ...base, endsOn: '2027-09-01' })).toBe('outside_school_year');
    expect(staffAssignmentProblem({ ...base, endsOn: '2027-08-31' })).toBeNull();
  });
});

describe('assignmentStandsOn', () => {
  const a = { startsOn: '2026-09-10', endsOn: '2027-06-10', cancelled: false };
  it('stands between its dates, ends included', () => {
    expect(assignmentStandsOn(a, '2026-09-09')).toBe(false);
    expect(assignmentStandsOn(a, '2026-09-10')).toBe(true);
    expect(assignmentStandsOn(a, '2027-06-10')).toBe(true);
    expect(assignmentStandsOn(a, '2027-06-11')).toBe(false);
    expect(assignmentStandsOn({ ...a, endsOn: null }, '2030-01-01')).toBe(true);
  });
  it('never stands once cancelled', () => {
    expect(assignmentStandsOn({ ...a, cancelled: true }, '2026-10-01')).toBe(false);
  });
});

describe('publicOrganigram', () => {
  const chart = {
    leadership: [
      { displayName: 'Dirigente Neri', role: 'principal' as const, userId: 'usr_1' },
      { displayName: 'Dsga Gialli', role: 'dsga' as const },
    ],
    assignments: [
      {
        displayName: 'Prof. Bianchi',
        kind: 'strategic_function' as const,
        title: 'Area 2 – Inclusione',
        className: null,
        campusName: null,
        startsOn: '2026-09-01',
      },
      {
        displayName: 'Prof. Rossi',
        kind: 'pcto_tutor' as const,
        title: 'Tutor PCTO',
        className: '4ª B',
        campusName: null,
      },
    ],
  };

  it('publishes nothing until the school turns it on', () => {
    expect(DEFAULT_PUBLIC_ORGANIGRAM.published).toBe(false);
    expect(publicOrganigram(chart)).toBeNull();
  });

  it('keeps the chosen kinds, with names and titles only', () => {
    const shown = publicOrganigram(chart, { ...DEFAULT_PUBLIC_ORGANIGRAM, published: true });
    expect(shown).toEqual({
      sectionSlug: 'organizzazione/articolazione-uffici',
      leadership: [
        { displayName: 'Dirigente Neri', role: 'principal' },
        { displayName: 'Dsga Gialli', role: 'dsga' },
      ],
      assignments: [
        {
          displayName: 'Prof. Bianchi',
          kind: 'strategic_function',
          title: 'Area 2 – Inclusione',
          className: null,
          campusName: null,
        },
      ],
    });
  });

  it('follows the choice of the school', () => {
    const shown = publicOrganigram(chart, {
      published: true,
      leadership: false,
      kinds: ['pcto_tutor'],
      sectionSlug: 'organizzazione',
    });
    expect(shown?.sectionSlug).toBe('organizzazione');
    expect(shown?.leadership).toEqual([]);
    expect(shown?.assignments.map((a) => a.displayName)).toEqual(['Prof. Rossi']);
  });
});

describe('schoolYearOn', () => {
  const years = [
    { id: 'a', startsOn: '2025-09-01', endsOn: '2026-08-31' },
    { id: 'b', startsOn: '2026-09-01', endsOn: '2027-08-31' },
  ];

  it('takes the year running, else the latest begun, else the first to come', () => {
    expect(schoolYearOn(years, '2026-11-08')?.id).toBe('b');
    expect(schoolYearOn(years, '2028-01-10')?.id).toBe('b');
    expect(schoolYearOn(years, '2020-01-10')?.id).toBe('a');
    expect(schoolYearOn([], '2026-11-08')).toBeNull();
  });
});
