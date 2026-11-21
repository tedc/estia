import { describe, expect, it } from 'vitest';
import {
  campaignOpen,
  checkDeliveryCampaign,
  deliveriesCsv,
  deliveryCampaignStatus,
  deliveryCounts,
  deliveryState,
  proposedDeadline,
} from './delivery-campaigns';

const base = {
  title: 'Piani di lavoro delle prime',
  audience: 'teaching_teachers' as const,
  classGroupIds: ['cls_1'],
  personIds: [],
  deadline: '2026-10-31',
};

describe('checkDeliveryCampaign', () => {
  it('accepts the posts of some classes, or of every class', () => {
    expect(checkDeliveryCampaign('teaching', base)).toEqual({ ok: true });
    expect(checkDeliveryCampaign('teaching', { ...base, classGroupIds: [] })).toEqual({ ok: true });
    expect(checkDeliveryCampaign('class', { ...base, audience: 'class_coordinators' })).toEqual({
      ok: true,
    });
  });

  it('asks the audience of the scope of the template only', () => {
    expect(checkDeliveryCampaign('class', base)).toEqual({
      ok: false,
      problems: [{ code: 'audience_not_in_scope', path: 'audience' }],
    });
    expect(checkDeliveryCampaign('trip', base)).toMatchObject({ ok: false });
  });

  it('wants people for people, refuses classes for them', () => {
    const people = { ...base, audience: 'people' as const };
    expect(checkDeliveryCampaign('person', people)).toEqual({
      ok: false,
      problems: [
        { code: 'classes_not_allowed', path: 'classGroupIds' },
        { code: 'people_missing', path: 'personIds' },
      ],
    });
    expect(
      checkDeliveryCampaign('person', { ...people, classGroupIds: [], personIds: ['usr_1'] }),
    ).toEqual({ ok: true });
  });

  it('refuses a blank title, repeated ids, an impossible day', () => {
    expect(
      checkDeliveryCampaign('teaching', {
        ...base,
        title: '  ',
        classGroupIds: ['cls_1', 'cls_1'],
        deadline: '2026-02-30',
      }),
    ).toEqual({
      ok: false,
      problems: [
        { code: 'title_missing', path: 'title' },
        { code: 'repeated', path: 'classGroupIds[1]' },
        { code: 'deadline_invalid', path: 'deadline' },
      ],
    });
    expect(
      checkDeliveryCampaign('class', {
        ...base,
        audience: 'class_coordinators',
        personIds: ['usr_1'],
      }),
    ).toMatchObject({ ok: false, problems: [{ code: 'people_not_allowed' }] });
  });
});

describe('proposedDeadline', () => {
  const year = { startsOn: '2026-09-01', endsOn: '2027-08-31' };
  it('puts the day of the template in the calendar of the year', () => {
    expect(proposedDeadline({ kind: 'yearly', month: 10, day: 31 }, year)).toBe('2026-10-31');
    expect(proposedDeadline({ kind: 'yearly', month: 6, day: 15 }, year)).toBe('2027-06-15');
    expect(proposedDeadline({ kind: 'yearly', month: 2, day: 29 }, year)).toBe('2027-02-28');
  });
  it('proposes nothing without a day of the year', () => {
    expect(proposedDeadline({ kind: 'none' }, year)).toBeNull();
    expect(proposedDeadline({ kind: 'days_before', days: 15 }, year)).toBeNull();
    expect(
      proposedDeadline({ kind: 'yearly', month: 8, day: 31 }, { ...year, endsOn: '2027-06-30' }),
    ).toBeNull();
  });
});

describe('deliveryState', () => {
  const at = { deadline: '2026-10-31', paperOn: null };
  const doc = (over: Partial<Parameters<typeof deliveryState>[0]['document'] & object> = {}) => ({
    status: 'submitted' as const,
    submittedOn: '2026-10-30',
    returned: false,
    cancelled: false,
    ...over,
  });

  it('is missing in time, then overdue', () => {
    expect(deliveryState({ ...at, today: '2026-10-31', document: null }).state).toBe('pending');
    expect(deliveryState({ ...at, today: '2026-11-01', document: null }).state).toBe('overdue');
    expect(
      deliveryState({ ...at, today: '2026-11-01', document: doc({ status: 'draft' }) }).state,
    ).toBe('overdue');
  });

  it('is handed in by the deadline or late, approved too', () => {
    expect(deliveryState({ ...at, today: '2026-11-05', document: doc() })).toEqual({
      state: 'delivered',
      channel: 'register',
      deliveredOn: '2026-10-30',
    });
    expect(
      deliveryState({
        ...at,
        today: '2026-11-05',
        document: doc({ status: 'approved', submittedOn: '2026-11-02' }),
      }).state,
    ).toBe('delivered_late');
  });

  it('is sent back while it waits to be handed in again', () => {
    expect(
      deliveryState({
        ...at,
        today: '2026-11-05',
        document: doc({ status: 'draft', returned: true }),
      }).state,
    ).toBe('returned');
  });

  it('counts paper recorded by the office, and ignores a cancelled document', () => {
    expect(
      deliveryState({
        ...at,
        paperOn: '2026-10-29',
        today: '2026-11-05',
        document: doc({ cancelled: true }),
      }),
    ).toEqual({ state: 'delivered', channel: 'paper', deliveredOn: '2026-10-29' });
    expect(
      deliveryState({ ...at, today: '2026-11-05', document: doc({ cancelled: true }) }).state,
    ).toBe('overdue');
  });
});

describe('campaign status, counts and CSV', () => {
  it('is open, closed or cancelled, and only an open one changes', () => {
    expect(deliveryCampaignStatus({ closedAt: null, cancelledAt: null })).toBe('open');
    expect(deliveryCampaignStatus({ closedAt: new Date(), cancelledAt: null })).toBe('closed');
    expect(campaignOpen('open')).toEqual({ ok: true });
    expect(campaignOpen('cancelled')).toEqual({ ok: false, reason: 'campaign_cancelled' });
    expect(campaignOpen('closed')).toEqual({ ok: false, reason: 'campaign_closed' });
  });

  it('counts the states', () => {
    expect(deliveryCounts(['pending', 'delivered', 'delivered', 'overdue'])).toEqual({
      pending: 1,
      overdue: 1,
      returned: 0,
      delivered: 2,
      delivered_late: 0,
      total: 4,
    });
  });

  it('writes one row per expected document, in Italian', () => {
    const csv = deliveriesCsv([
      {
        className: '1ª A',
        campusName: 'Sede',
        schoolOrder: 'secondaria_secondo_grado',
        subjectName: 'Matematica',
        personName: 'Prof. Rossi',
        state: 'delivered_late',
        channel: 'paper',
        deliveredOn: '2026-11-02',
      },
    ]);
    expect(csv.split('\r\n')[1]).toBe(
      '1ª A;Sede;secondaria_secondo_grado;Matematica;Prof. Rossi;Consegnato in ritardo;02/11/2026;su carta',
    );
  });
});
