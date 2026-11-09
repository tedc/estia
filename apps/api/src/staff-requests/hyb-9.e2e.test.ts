import { auditLog } from '@registro/db';
import { addDays, isoWeekday } from '@registro/domain';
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

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
// A Thursday at least a week ahead: ferie are asked with notice.
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);
const HANDED_IN = addDays(today, -1);

type Member = { userId: string; client: Client };

/**
 * Requests of the personnel handed in on paper (HYB-9): the office records them for the person
 * with the day they were handed in; protocolled and decided as the others, in the register or on
 * the form; refused when the school takes only the register; the balances count them.
 */
describe.skipIf(!HAS_TEST_DATABASE)('personnel desk: requests on paper (HYB-9)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;

  async function channels(submissionChannel: string, decisionChannel = 'both') {
    const current = (await principal.client.get('/school/staff-leave-settings')).json();
    const saved = await principal.client.post('/school/staff-leave-settings', {
      ...current,
      submissionChannel,
      decisionChannel,
    });
    expect(saved.statusCode).toBeLessThan(300);
  }

  const balanceOf = async (userId: string) =>
    (await s.secretary.get(`/staff-requests/balance?userId=${userId}&date=${DAY}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both: the setting reads both ways', async () => {
    expect((await principal.client.get('/school/staff-leave-settings')).json()).toMatchObject({
      submissionChannel: 'both',
      decisionChannel: 'both',
    });
  });

  it('records a form for a teacher, protocolled, counted in the balance, decided in the register', async () => {
    const before = await balanceOf(s.teacher.userId);
    const form = {
      kind: 'holiday',
      startsOn: DAY,
      endsOn: DAY,
      applicantId: s.teacher.userId,
      submittedOn: HANDED_IN,
    };
    // Only who handles personnel matters records a form; a teacher does not.
    expect(error(await s.otherTeacher.client.post('/staff-requests/paper', form))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await s.secretary.post('/staff-requests/paper', {
          ...form,
          submittedOn: addDays(today, 1),
        }),
      ),
    ).toEqual([422, 'date_in_future']);
    const response = await s.secretary.post('/staff-requests/paper', form);
    expect(response.statusCode).toBe(201);
    const { id, status, protocolSignature } = response.json();
    expect(status).toBe('pending');
    expect(protocolSignature).toMatch(/^\d{7}\/\d{4}$/);

    // The applicant finds it among theirs, with where and when it was handed in.
    expect((await s.teacher.client.get('/staff-requests/mine')).json()).toMatchObject([
      { id, channel: 'paper', submittedOn: HANDED_IN, recordedBy: expect.any(String) },
    ]);
    expect((await s.secretary.get('/staff-requests/paper')).json()).toMatchObject([{ id }]);
    const after = await balanceOf(s.teacher.userId);
    expect(after.holidayDays.remaining).toBe(before.holidayDays.remaining - 1);

    // Who recorded it is in the audit log, without the kind.
    const audit = await h.owner.db.select().from(auditLog).where(eq(auditLog.targetId, id));
    expect(audit).toMatchObject([
      {
        action: 'staff_request.record_paper',
        details: expect.objectContaining({ submittedOn: HANDED_IN }),
      },
    ]);
    expect(JSON.stringify(audit[0]?.details)).not.toMatch(/holiday/);

    // The office keeps the scan of the form.
    const scan = await s.secretary.postBytes(
      `/attachments?ownerKind=staff_request&ownerId=${id}&filename=modulo.pdf`,
      PDF,
    );
    expect(scan.statusCode).toBe(201);

    const decision = await principal.client.post(`/staff-requests/${id}/decide`, {
      status: 'approved',
    });
    expect(decision.statusCode).toBe(201);
    expect((await s.teacher.client.get('/staff-requests/mine')).json()).toMatchObject([
      { id, status: 'approved', decisionChannel: 'register', decidedOn: null },
    ]);
  });

  it('records a decision written on the form, with who decided and the day', async () => {
    const id = await created(
      s.secretary.post('/staff-requests/paper', {
        kind: 'personal_permit',
        startsOn: DAY,
        endsOn: DAY,
        reason: 'Motivi di famiglia',
        applicantId: s.teacher.userId,
        submittedOn: HANDED_IN,
      }),
    );
    // Who is named must hold the power: the other teacher does not decide.
    expect(
      error(
        await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
          status: 'approved',
          deciderId: s.otherTeacher.userId,
          decidedOn: today,
        }),
      ),
    ).toEqual([422, 'not_the_decider']);
    expect(
      error(
        await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
          status: 'approved',
          deciderId: principal.userId,
          decidedOn: addDays(HANDED_IN, -1),
        }),
      ),
    ).toEqual([422, 'decided_before_submission']);
    const response = await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
      status: 'approved',
      deciderId: principal.userId,
      decidedOn: today,
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ status: 'approved', decidedBy: principal.userId });
    expect(response.json().staffAbsenceId).toMatch(/^sab_/);
    expect((await s.teacher.client.get('/staff-requests/mine')).json()).toMatchObject([
      {
        id,
        status: 'approved',
        decidedBy: principal.userId,
        decisionChannel: 'paper',
        decidedOn: today,
        decisionRecordedBy: expect.any(String),
        decisionProtocolSignature: expect.stringMatching(/^\d{7}\//),
      },
      expect.anything(),
    ]);
    expect(
      error(
        await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
          status: 'rejected',
          reason: 'Ripensamento',
          deciderId: principal.userId,
          decidedOn: today,
        }),
      ),
    ).toEqual([422, 'already_decided']);
  });

  it('is cancelled by the office with a reason while pending, never deleted', async () => {
    const id = await created(
      s.secretary.post('/staff-requests/paper', {
        kind: 'leave',
        startsOn: DAY,
        endsOn: DAY,
        applicantId: s.otherTeacher.userId,
        submittedOn: today,
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/staff-requests/${id}/cancel-paper`, { reason: 'Errore' }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      (await s.secretary.post(`/staff-requests/${id}/cancel-paper`, { reason: 'Modulo sbagliato' }))
        .statusCode,
    ).toBe(201);
    const [mine] = (await s.otherTeacher.client.get('/staff-requests/mine')).json();
    expect(mine).toMatchObject({ id, cancellation: { reason: 'Modulo sbagliato' } });
  });

  it('follows the school: only the register refuses paper, only paper refuses the register', async () => {
    await channels('register', 'register');
    expect(
      error(
        await s.secretary.post('/staff-requests/paper', {
          kind: 'leave',
          startsOn: DAY,
          endsOn: DAY,
          applicantId: s.teacher.userId,
          submittedOn: today,
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
    const id = await created(
      s.teacher.client.post('/staff-requests', { kind: 'leave', startsOn: DAY, endsOn: DAY }),
    );
    expect(
      error(
        await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
          status: 'approved',
          deciderId: principal.userId,
          decidedOn: today,
        }),
      ),
    ).toEqual([422, 'paper_not_used']);

    await channels('paper', 'paper');
    expect(
      error(
        await s.teacher.client.post('/staff-requests', {
          kind: 'leave',
          startsOn: DAY,
          endsOn: DAY,
        }),
      ),
    ).toEqual([422, 'register_not_used']);
    expect(
      error(await principal.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })),
    ).toEqual([422, 'register_not_used']);
    await channels('both');
  });

  it('decides on paper a request submitted in the register, when the school decides on paper', async () => {
    await channels('both', 'paper');
    const id = await created(
      s.otherTeacher.client.post('/staff-requests', { kind: 'leave', startsOn: DAY, endsOn: DAY }),
    );
    // The office finds it among the requests it handles on paper, to record the signed decision.
    const listed = (await s.secretary.get('/staff-requests/paper')).json();
    expect(listed).toEqual(
      expect.arrayContaining([expect.objectContaining({ id, channel: 'register' })]),
    );
    expect(
      error(await principal.client.post(`/staff-requests/${id}/decide`, { status: 'approved' })),
    ).toEqual([422, 'register_not_used']);
    const response = await s.secretary.post(`/staff-requests/${id}/paper-decision`, {
      status: 'approved',
      deciderId: principal.userId,
      decidedOn: today,
    });
    expect(response.statusCode).toBe(201);
    const [mine] = (await s.otherTeacher.client.get('/staff-requests/mine')).json();
    expect(mine).toMatchObject({
      id,
      channel: 'register',
      status: 'approved',
      decisionChannel: 'paper',
      decidedOn: today,
    });
    await channels('both');
  });
});
