import { describe, expect, it } from 'vitest';
import {
  attendanceMovementProblem,
  bodyRoleMay,
  checkConvocation,
  DEFAULT_CONVOCATION_NOTICE_RULES,
  electionOutcome,
  knownNoticeByKind,
  meetingMinutesDraft,
  minutesOfPoints,
  noticeDaysFor,
  pointsOfMinutes,
  presentAtItem,
  presentCountAtItem,
} from './bodies';

describe('noticeDaysFor', () => {
  const rules = { defaultDays: 5, byKind: { school_council: 7, class_council: 0 } } as const;

  it('uses the notice the regulations set for the kind of body', () => {
    expect(noticeDaysFor('school_council', rules)).toBe(7);
    expect(noticeDaysFor('class_council', rules)).toBe(0);
  });

  it('falls back on the school notice for the other kinds', () => {
    expect(noticeDaysFor('teachers_board', rules)).toBe(5);
    expect(noticeDaysFor('glo', DEFAULT_CONVOCATION_NOTICE_RULES)).toBe(5);
  });

  it('decides the convocation with the notice of the kind', () => {
    const now = new Date('2026-10-21T10:00:00Z');
    const input = {
      now,
      scheduledAt: new Date('2026-10-27T15:00:00Z'),
      urgent: false,
      agendaItems: 1,
    };
    expect(
      checkConvocation({ ...input, noticeDays: noticeDaysFor('teachers_board', rules) }).ok,
    ).toBe(true);
    expect(
      checkConvocation({ ...input, noticeDays: noticeDaysFor('school_council', rules) }),
    ).toEqual({
      ok: false,
      reason: 'notice_too_short',
    });
  });
});

describe('knownNoticeByKind', () => {
  it('keeps the known kinds with a valid number of days', () => {
    expect(
      knownNoticeByKind({
        school_council: 7,
        glo: 0,
        retired_kind: 3,
        committee: 61,
        department: 2.5,
      }),
    ).toEqual({ school_council: 7, glo: 0 });
  });

  it('reads anything else as no notice by kind', () => {
    expect(knownNoticeByKind(null)).toEqual({});
    expect(knownNoticeByKind([3])).toEqual({});
    expect(knownNoticeByKind('x')).toEqual({});
  });
});

describe('checkConvocation', () => {
  const now = new Date('2026-10-21T10:00:00Z');
  const base = { now, noticeDays: 5, urgent: false, agendaItems: 2 };
  it('wants a future date with notice and an agenda, unless urgent', () => {
    expect(checkConvocation({ ...base, scheduledAt: new Date('2026-10-27T15:00:00Z') })).toEqual({
      ok: true,
    });
    expect(
      checkConvocation({ ...base, scheduledAt: new Date('2026-10-23T15:00:00Z') }),
    ).toMatchObject({
      reason: 'notice_too_short',
    });
    expect(
      checkConvocation({ ...base, urgent: true, scheduledAt: new Date('2026-10-23T15:00:00Z') }),
    ).toEqual({
      ok: true,
    });
    expect(
      checkConvocation({ ...base, scheduledAt: new Date('2026-10-20T15:00:00Z') }),
    ).toMatchObject({
      reason: 'in_the_past',
    });
    expect(
      checkConvocation({ ...base, agendaItems: 0, scheduledAt: new Date('2026-10-30T15:00:00Z') }),
    ).toMatchObject({ reason: 'agenda_required' });
  });
});

describe('bodyRoleMay', () => {
  it('lets the chair do everything and the secretary record', () => {
    expect(bodyRoleMay('chair', 'convene')).toBe(true);
    expect(bodyRoleMay('secretary', 'convene')).toBe(false);
    expect(bodyRoleMay('secretary', 'minutes')).toBe(true);
    expect(bodyRoleMay('teacher', 'attendance')).toBe(false);
    expect(bodyRoleMay(null, 'minutes')).toBe(false);
  });
});

describe('electionOutcome', () => {
  it('elects the most voted, asks a draw for a tie on the last seat', () => {
    const list = [
      { id: 'a', votes: 10 },
      { id: 'b', votes: 7 },
      { id: 'c', votes: 7 },
      { id: 'd', votes: 2 },
      { id: 'e', votes: 0 },
    ];
    expect(electionOutcome(list, 1)).toEqual({ ok: true, elected: ['a'] });
    expect(electionOutcome(list, 2)).toEqual({
      ok: false,
      reason: 'tie_needs_draw',
      tied: ['b', 'c'],
      seatsLeft: 1,
    });
    expect(electionOutcome(list, 2, ['c'])).toEqual({ ok: true, elected: ['a', 'c'] });
    expect(electionOutcome(list, 2, ['d'])).toEqual({ ok: false, reason: 'draw_invalid' });
    expect(electionOutcome(list, 3)).toEqual({ ok: true, elected: ['a', 'b', 'c'] });
    expect(electionOutcome(list, 10)).toEqual({ ok: true, elected: ['a', 'b', 'c', 'd'] });
  });
});

describe('meetingMinutesDraft', () => {
  it('lists the present, the absent and the agenda', () => {
    const text = meetingMinutesDraft({
      bodyName: 'Consiglio della classe 4ª B',
      scheduledAt: '2026-11-10 15:00',
      place: 'Aula 12',
      present: ['Prof. Rossi'],
      absent: ['Prof. Bianchi'],
      agenda: ['Andamento didattico', 'Uscite'],
    });
    expect(text).toContain('Presenti: Prof. Rossi.');
    expect(text).toContain('2. Uscite');
  });
});

describe('attendance by agenda item (DEL-2)', () => {
  const at = (
    present: boolean | null,
    left: number | null = null,
    arrived: number | null = null,
  ) => ({
    present,
    leftBeforePosition: left,
    arrivedAtPosition: arrived,
  });

  it('counts who was there for each item', () => {
    const attendance = [at(true), at(true, 2), at(true, null, 3), at(false), at(null)];
    expect(presentCountAtItem(attendance, 1)).toBe(2);
    expect(presentCountAtItem(attendance, 2)).toBe(1);
    expect(presentCountAtItem(attendance, 3)).toBe(2);
    expect(presentAtItem(at(true, 3, 2), 2)).toBe(true);
    expect(presentAtItem(at(true, 3, 2), 3)).toBe(false);
  });

  it('refuses movements that do not hold', () => {
    expect(attendanceMovementProblem(at(true))).toBeNull();
    expect(attendanceMovementProblem(at(false, 2))).toBe('movement_needs_present');
    expect(attendanceMovementProblem(at(null, null, 2))).toBe('movement_needs_present');
    expect(attendanceMovementProblem(at(true, 1))).toBe('left_before_first_item');
    expect(attendanceMovementProblem(at(true, null, 1))).toBe('arrived_at_first_item');
    expect(attendanceMovementProblem(at(true, 2, 2))).toBe('left_before_arriving');
    expect(attendanceMovementProblem(at(true, 3, 2))).toBeNull();
  });

  it('writes in the draft who left and who arrived, at the start of the item', () => {
    const text = meetingMinutesDraft({
      bodyName: 'Collegio dei docenti',
      scheduledAt: '2026-11-10 15:00',
      place: 'Aula magna',
      present: ['Prof. Rossi', 'Prof. Verdi'],
      absent: [],
      agenda: ['Piano annuale', 'Viaggi'],
      movements: [
        { name: 'Prof. Rossi', position: 2, kind: 'left' },
        { name: 'Prof. Verdi', position: 2, kind: 'arrived' },
      ],
    });
    expect(text).toContain(
      'Punto 2: Viaggi\n\nProf. Rossi esce prima del punto 2.\nProf. Verdi entra al punto 2.',
    );
    expect(text.indexOf('esce prima')).toBeGreaterThan(text.indexOf('Punto 2'));
  });
});

describe('minutes point by point', () => {
  const agenda = [
    { id: 'b', position: 2, title: 'Andamento didattico' },
    { id: 'a', position: 1, title: 'Approvazione del verbale precedente' },
    { id: 'c', position: 3, title: 'Varie' },
  ];
  it('writes the points in agenda order, without the empty ones, and reads them back', () => {
    const text = minutesOfPoints(agenda, [
      { agendaItemId: 'b', text: 'Andamento regolare.' },
      { agendaItemId: 'a', text: ' Approvato. ' },
      { agendaItemId: 'c', text: '  ' },
    ]);
    expect(text).toBe(
      '## 1. Approvazione del verbale precedente\n\nApprovato.\n\n## 2. Andamento didattico\n\nAndamento regolare.',
    );
    expect(pointsOfMinutes(text, agenda)).toEqual([
      { agendaItemId: 'a', text: 'Approvato.' },
      { agendaItemId: 'b', text: 'Andamento regolare.' },
    ]);
  });
  it('does not split minutes written as one text', () => {
    expect(pointsOfMinutes('Verbale scritto altrove.', agenda)).toBeNull();
    expect(
      pointsOfMinutes('Premessa.\n\n## 1. Approvazione del verbale precedente\n\nSì', agenda),
    ).toBeNull();
    expect(pointsOfMinutes('## 9. Punto tolto\n\nTesto', agenda)).toBeNull();
    expect(pointsOfMinutes('## 1. Un altro titolo\n\nTesto', agenda)).toBeNull();
  });
});
