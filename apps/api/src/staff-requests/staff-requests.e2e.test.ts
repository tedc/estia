import { auditLog } from '@registro/db';
import { addDays, isoWeekday, newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// A Thursday at least a week ahead: requests of ferie and short permits are not retroactive.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);
const YEAR = Number(today.slice(0, 4));

type Member = { userId: string; client: Client };

/** Submitted and protocolled, decided once by the principal or the DSGA, become staff absences. */
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  let dsga: Member;
  let caretaker: Member;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    caretaker = await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teachings[0].id,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('protocols ferie of a teacher, approved by the principal into the cover dashboard', async () => {
    const holiday = { kind: 'holiday', startsOn: DAY, endsOn: DAY };
    expect(error(await s.parent.client.post('/staff-requests', holiday))).toEqual([
      403,
      'role_required',
    ]);
    const submitted = await s.teacher.client.post('/staff-requests', holiday);
    expect(submitted.statusCode).toBe(201);
    const { id, status, protocolSignature } = submitted.json();
    expect(status).toBe('pending');
    expect(protocolSignature).toMatch(/^0000001\/\d{4}$/);
    // The school had no titolario: the request is filed in «VII.4 Assenze» all the same.
    // Reserved: the office sees the number and the class, the principal who decides the content.
    const entries = (await s.secretary.get(`/protocol/entries?year=${YEAR}`)).json();
    expect(entries).toMatchObject([
      {
        direction: 'incoming',
        correspondent: 'Riservato',
        classificationCode: 'VII.4',
        subject: 'Riservato',
        reserved: true,
      },
    ]);
    const forPrincipal = (await principal.client.get(`/protocol/entries?year=${YEAR}`)).json();
    expect(forPrincipal).toMatchObject([
      {
        correspondent: 'Prof. Rossi',
        subject: expect.stringMatching(/^Istanza del personale del /),
      },
    ]);

    expect((await dsga.client.get('/staff-requests/to-decide')).json()).toEqual([]);
    expect(error(await s.teacher.client.get('/staff-requests/to-decide'))).toEqual([
      403,
      'role_required',
    ]);
    expect((await principal.client.get('/staff-requests/to-decide')).json()).toMatchObject([
      { id, kind: 'holiday', applicantName: 'Prof. Rossi', deciderRole: 'principal' },
    ]);
    expect(
      error(await dsga.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })),
    ).toEqual([403, 'not_your_decision']);
    const decision = await principal.client.post(`/staff-requests/${id}/decide`, {
      status: 'approved',
    });
    expect(decision.statusCode).toBe(201);
    expect(decision.json()).toMatchObject({ status: 'approved', hourBankEntryId: null });
    expect(decision.json().staffAbsenceId).toMatch(/^sab_/);
    expect(
      error(
        await principal.client.post(`/staff-requests/${id}/decide`, {
          status: 'rejected',
          reason: 'Ripensamento',
        }),
      ),
    ).toEqual([422, 'already_decided']);

    const dashboard = (await principal.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(dashboard.uncovered).toMatchObject([
      { className: '4ª B', slot: 2, absentTeacherName: 'Prof. Rossi' },
    ]);
    expect((await s.teacher.client.get('/staff-requests/mine')).json()).toMatchObject([
      {
        id,
        status: 'approved',
        protocolSignature,
        decisionProtocolSignature: expect.stringMatching(/^0000002\//),
      },
    ]);
  });

  it('turns an approved short permit into minutes owed in the hour bank', async () => {
    const short = { kind: 'short_permit', startsOn: DAY, endsOn: DAY, fromSlot: 1, toSlot: 1 };
    expect(error(await s.otherTeacher.client.post('/staff-requests', short))).toEqual([
      400,
      'minutes_required',
    ]);
    expect(
      error(await s.otherTeacher.client.post('/staff-requests', { ...short, minutes: 180 })),
    ).toEqual([422, 'short_permit_too_long']);
    const id = await created(
      s.otherTeacher.client.post('/staff-requests', { ...short, minutes: 60 }),
    );
    const decision = (
      await principal.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })
    ).json();
    expect(decision.hourBankEntryId).toMatch(/^hbk_/);
    const bank = (
      await s.otherTeacher.client.get(`/teachers/${s.otherTeacher.userId}/hour-bank`)
    ).json();
    expect(bank).toMatchObject({ balance: 60, entries: [{ kind: 'owed', minutes: 60 }] });
  });

  it('sends the ATA personnel to the DSGA, who rejects with a reason', async () => {
    const id = await created(
      caretaker.client.post('/staff-requests', {
        kind: 'personal_permit',
        startsOn: DAY,
        endsOn: DAY,
        reason: 'Motivi familiari',
      }),
    );
    expect((await principal.client.get('/staff-requests/to-decide')).json()).toEqual([]);
    expect(
      error(await principal.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })),
    ).toEqual([403, 'not_your_decision']);
    expect(
      error(await dsga.client.post(`/staff-requests/${id}/decide`, { status: 'rejected' })),
    ).toEqual([400, 'validation_failed']);
    const decision = (
      await dsga.client.post(`/staff-requests/${id}/decide`, {
        status: 'rejected',
        reason: 'Servizio non coperto in quel giorno',
      })
    ).json();
    expect(decision).toMatchObject({ status: 'rejected', staffAbsenceId: null });
    expect((await caretaker.client.get('/staff-requests/mine')).json()).toMatchObject([
      { status: 'rejected', decisionReason: 'Servizio non coperto in quel giorno' },
    ]);
    // The DSGA's own requests go to the principal.
    const own = await created(
      dsga.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }),
    );
    expect(
      error(await dsga.client.post(`/staff-requests/${own}/decide`, { status: 'approved' })),
    ).toEqual([403, 'not_your_decision']);
    expect((await principal.client.get('/staff-requests/to-decide')).json()).toMatchObject([
      { id: own, deciderRole: 'principal' },
    ]);
  });

  it('records an illness notice at once, without health details anywhere', async () => {
    const illness = {
      kind: 'illness',
      startsOn: today,
      endsOn: addDays(today, 2),
      certificateProtocol: '123456789',
    };
    expect(
      error(await s.teacher.client.post('/staff-requests', { ...illness, reason: 'Influenza' })),
    ).toEqual([400, 'validation_failed']);
    const response = (await s.teacher.client.post('/staff-requests', illness)).json();
    expect(response).toMatchObject({ status: 'recorded' });
    expect(response.staffAbsenceId).toMatch(/^sab_/);
    expect(
      error(
        await principal.client.post(`/staff-requests/${response.id}/decide`, {
          status: 'approved',
        }),
      ),
    ).toEqual([422, 'already_decided']);
    const absences = (
      await s.secretary.get(`/staff-absences?from=${today}&to=${addDays(today, 2)}`)
    ).json();
    expect(absences).toMatchObject([{ displayName: 'Prof. Rossi', kind: 'illness' }]);
    const entries = (await s.secretary.get(`/protocol/entries?year=${YEAR}`)).json();
    expect(JSON.stringify(entries)).not.toMatch(/malattia|illness/i);
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.targetId, response.id));
    expect(audit).toHaveLength(1);
    expect(JSON.stringify(audit[0]?.details)).not.toMatch(/illness|123456789/);
  });

  it('is withdrawn by its applicant before the decision, and then not decided', async () => {
    const id = await created(
      s.teacher.client.post('/staff-requests', { kind: 'leave', startsOn: DAY, endsOn: DAY }),
    );
    expect(
      error(
        await s.otherTeacher.client.post(`/staff-requests/${id}/withdraw`, {
          reason: 'Per errore',
        }),
      ),
    ).toEqual([403, 'not_your_request']);
    await created(s.teacher.client.post(`/staff-requests/${id}/withdraw`, { reason: 'Non serve' }));
    expect(
      error(await principal.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })),
    ).toEqual([422, 'request_withdrawn']);
    expect(
      error(
        await s.teacher.client.post('/staff-requests', {
          kind: 'strike',
          startsOn: DAY,
          endsOn: DAY,
          communicationId: newId('communication'),
        }),
      ),
    ).toEqual([422, 'not_a_strike_circular']);
    expect(
      error(
        await principal.client.post('/staff-requests', {
          kind: 'holiday',
          startsOn: DAY,
          endsOn: DAY,
        }),
      ),
    ).toEqual([422, 'principal_request']);
  });

  it('limits each person by contract and shows the balance left (PERS-4)', async () => {
    const junior = await addMember(s, 'teacher', 'Prof. Nuova');
    const contract = {
      userId: junior.userId,
      validFrom: '2026-09-01',
      serviceStartOn: '2025-09-01',
      weeklyMinutes: 600,
      partTimePercent: 50,
    };
    // Only who handles personnel matters records a contract or reads someone else's balance.
    expect(error(await s.otherTeacher.client.post('/staff-requests/contracts', contract))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(await s.otherTeacher.client.get(`/staff-requests/balance?userId=${junior.userId}`)),
    ).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/staff-requests/balance'))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await s.secretary.post('/staff-requests/contracts', {
          ...contract,
          userId: s.parent.userId,
        }),
      ),
    ).toEqual([404, 'member_not_found']);
    await created(s.secretary.post('/staff-requests/contracts', contract));

    // First three years of service: 30 days, half of them in part time; short permits up to the
    // weekly hours.
    const before = (await junior.client.get(`/staff-requests/balance?date=${DAY}`)).json();
    expect(before).toMatchObject({
      holidayDays: { allowed: 15, remaining: 15 },
      shortPermitMinutes: { allowed: 600, remaining: 600 },
    });
    expect(
      error(
        await junior.client.post('/staff-requests', {
          kind: 'holiday',
          startsOn: DAY,
          endsOn: addDays(DAY, 20),
        }),
      ),
    ).toEqual([422, 'holiday_days_exceeded']);
    await created(
      junior.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }),
    );
    const after = (
      await s.secretary.get(`/staff-requests/balance?userId=${junior.userId}&date=${DAY}`)
    ).json();
    expect(after.holidayDays).toEqual({ allowed: 15, remaining: 14 });
  });
});
