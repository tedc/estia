import { auditLog } from '@registro/db';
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

type Summary = {
  id: string;
  channel: string;
  paperDocument: string | null;
  signedBy: { kind: string; guardianshipId: string | null } | null;
  signedOn: string | null;
  justifiedBy: string;
  accepted: boolean;
};

/**
 * Justifications between the booklet and the register (HYB-4): the teacher records the booklet
 * with the guardian who signed it; the school chooses register, paper or both; cancelled with a
 * reason, never deleted.
 */
describe.skipIf(!HAS_TEST_DATABASE)('justifications from the booklet or the register', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let mother: string;
  const absence = (date: string) =>
    created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date,
        kind: 'absence',
      }),
    );
  const eventOf = async (id: string) =>
    (
      (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json() as {
        attendance: { id: string; justified: boolean; justification?: Summary | null }[];
      }
    ).attendance.find((a) => a.id === id);
  const choose = (justificationChannel: string) =>
    created(
      principal.client.post('/school/register-settings', {
        topicCorrectionDays: 0,
        justificationChannel,
      }),
    );
  const booklet = (attendanceEventId: string, signedOn = '2026-10-20') => ({
    attendanceEventId,
    reason: 'Motivi di famiglia',
    paper: {
      document: 'booklet',
      signedBy: { kind: 'guardian', guardianshipId: mother },
      signedOn,
    },
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    const guardians = (await s.secretary.get(`/students/${s.studentId}/guardians`)).json();
    mother = guardians.guardians[0].guardianshipId;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both forms: the family has its button', async () => {
    expect((await s.teacher.client.get('/school/register-settings')).json()).toMatchObject({
      justificationChannel: 'both',
    });
    expect((await s.parent.client.get('/me/students')).json()).toEqual([
      expect.objectContaining({ id: s.studentId, mayJustify: true, justificationChannel: 'both' }),
    ]);
  });

  it('records the booklet with the guardian who signed it and the date written on it', async () => {
    const event = await absence('2026-10-19');
    const id = await created(s.teacher.client.post('/justifications', booklet(event)));
    expect(await eventOf(event)).toMatchObject({
      justified: true,
      justification: {
        id,
        channel: 'paper',
        paperDocument: 'booklet',
        signedBy: { kind: 'guardian', guardianshipId: mother },
        signedOn: '2026-10-20',
        justifiedBy: s.teacher.userId,
        accepted: false,
      },
    });
    const [row] = await h.owner.db
      .select({ action: auditLog.action, details: auditLog.details })
      .from(auditLog)
      .where(eq(auditLog.targetId, id));
    expect(row).toMatchObject({
      action: 'justification.create',
      details: { channel: 'paper', paperDocument: 'booklet', signedByGuardianId: mother },
    });
    // The reason may speak of health: never in the audit log.
    expect(JSON.stringify(row?.details)).not.toContain('famiglia');
  });

  it('refuses a signer who may not sign and a date after today', async () => {
    const event = await absence('2026-10-20');
    expect(
      error(
        await s.teacher.client.post('/justifications', {
          ...booklet(event),
          paper: { document: 'form', signedBy: { kind: 'student' }, signedOn: '2026-10-20' },
        }),
      ),
    ).toEqual([422, 'signer_not_adult']);
    expect(
      error(await s.teacher.client.post('/justifications', booklet(event, '2099-01-01'))),
    ).toEqual([422, 'signed_on_in_future']);
    expect(error(await s.parent.client.post('/justifications', booklet(event)))).toEqual([
      403,
      'paper_justification_staff_only',
    ]);
  });

  it('cancels a paper justification with a reason: the absence is to justify again', async () => {
    const event = await absence('2026-10-21');
    const id = await created(s.teacher.client.post('/justifications', booklet(event)));
    expect(
      error(await s.otherTeacher.client.post(`/justifications/${id}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, expect.any(String)]);
    await created(
      s.teacher.client.post(`/justifications/${id}/cancel`, { reason: 'Firma di un altro alunno' }),
    );
    expect(await eventOf(event)).toMatchObject({ justified: false, justification: null });
    expect(
      error(await s.teacher.client.post(`/justifications/${id}/cancel`, { reason: 'Di nuovo' })),
    ).toEqual([404, 'justification_not_found']);
    const actions = await h.owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(eq(auditLog.targetId, id));
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(['justification.create', 'justification.cancel']),
    );
    // A new one may be written.
    await created(s.teacher.client.post('/justifications', booklet(event)));
  });

  it('keeps the scan of the booklet page for the class', async () => {
    const event = await absence('2026-10-22');
    const id = await created(s.teacher.client.post('/justifications', booklet(event)));
    const pdf = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=justification&ownerId=${id}&filename=libretto.pdf`;
    expect(error(await s.otherTeacher.client.postBytes(`/attachments?${query}`, pdf))[0]).toBe(403);
    expect((await s.teacher.client.postBytes(`/attachments?${query}`, pdf)).statusCode).toBe(201);
  });

  it('with the register only refuses paper, with a stable code', async () => {
    await choose('register');
    const event = await absence('2026-10-23');
    expect(error(await s.teacher.client.post('/justifications', booklet(event)))).toEqual([
      422,
      'paper_justification_disabled',
    ]);
    // A client written before HYB-4 is paper too.
    expect(
      error(
        await s.teacher.client.post('/justifications', {
          attendanceEventId: event,
          reason: 'Portata a scuola',
        }),
      ),
    ).toEqual([422, 'paper_justification_disabled']);
    await created(
      s.parent.client.post('/justifications', { attendanceEventId: event, reason: 'Febbre' }),
    );
    expect((await eventOf(event))?.justification).toMatchObject({
      channel: 'register',
      signedBy: null,
      justifiedBy: s.parent.userId,
    });
  });

  it('with the booklet only the family sees the absences but has no button', async () => {
    await choose('paper');
    const event = await absence('2026-10-26');
    expect((await s.parent.client.get('/me/students')).json()).toEqual([
      expect.objectContaining({ mayJustify: false, justificationChannel: 'paper' }),
    ]);
    expect(
      error(
        await s.parent.client.post('/justifications', {
          attendanceEventId: event,
          reason: 'Febbre',
        }),
      ),
    ).toEqual([422, 'register_justification_disabled']);
    expect(
      (await s.parent.client.get(`/students/${s.studentId}/overview`))
        .json()
        .attendance.some((a: { id: string }) => a.id === event),
    ).toBe(true);
    await created(s.teacher.client.post('/justifications', booklet(event, '2026-10-27')));
    await choose('both');
  });
});
