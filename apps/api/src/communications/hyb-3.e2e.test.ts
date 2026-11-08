import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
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

/**
 * Circulars between paper and register (HYB-3): the presa visione and the strike adhesion signed
 * on the paper sheet, recorded by the office, cancelled with a reason, counted apart.
 */
describe.skipIf(!HAS_TEST_DATABASE)('circulars on paper, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  let dsga: Client;
  let strike: string;
  const toTeachers = { scope: 'school', roles: ['teacher'] };

  const publish = async (title: string, extra: object = {}) => {
    const id = await created(
      dsga.post('/circulars', {
        title,
        body: 'Testo della circolare.',
        audience: toTeachers,
        ...extra,
      }),
    );
    await created(principal.post(`/circulars/${id}/publish`));
    return id;
  };
  const choose = async (circularAcknowledgement: string, circularAdhesion: string) => {
    const current = (await principal.get('/school/communication-settings')).json();
    const response = await principal.post('/school/communication-settings', {
      ...current,
      circularAcknowledgement,
      circularAdhesion,
    });
    expect(response.statusCode).toBe(201);
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente Neri')).client;
    dsga = (await addMember(s, 'dsga', 'DSGA Gialli')).client;
    strike = await publish('Sciopero del 30 novembre', { adhesion: { kind: 'strike' } });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with both, and prints the sheet with signature and strike columns', async () => {
    expect((await s.teacher.client.get('/school/communication-settings')).json()).toMatchObject({
      circularAcknowledgement: 'both',
      circularAdhesion: 'both',
    });
    await s.teacher.client.post(`/communications/${strike}/read`);
    const sheet = (await dsga.get(`/communications/${strike}/sheet`)).json();
    expect(sheet).toMatchObject({
      number: 1,
      title: 'Sciopero del 30 novembre',
      signature: true,
      choices: ['join', 'not_join', 'undecided'],
    });
    expect(
      sheet.rows.map((r: { displayName: string; readAt: string | null }) => [
        r.displayName,
        r.readAt !== null,
      ]),
    ).toEqual([
      ['Prof. Bianchi', false],
      ['Prof. Rossi', true],
    ]);
    expect(error(await s.teacher.client.get(`/communications/${strike}/sheet`))).toEqual([
      403,
      'not_your_communication',
    ]);
  });

  it('records «firmato sul foglio», never for who read in the register', async () => {
    const first = await dsga.post(`/communications/${strike}/paper-reads`, {
      userIds: [s.teacher.userId, s.otherTeacher.userId],
    });
    expect(first.statusCode).toBe(201);
    expect(first.json()).toEqual({
      recorded: [s.otherTeacher.userId],
      skipped: [{ userId: s.teacher.userId, reason: 'already_read' }],
    });
    expect(
      (
        await dsga.post(`/communications/${strike}/paper-reads`, {
          userIds: [s.otherTeacher.userId],
        })
      ).json(),
    ).toEqual({
      recorded: [],
      skipped: [{ userId: s.otherTeacher.userId, reason: 'already_marked' }],
    });
    expect(
      error(
        await dsga.post(`/communications/${strike}/paper-reads`, { userIds: [s.parent.userId] }),
      ),
    ).toEqual([404, 'recipient_not_found']);
    expect(
      error(
        await s.teacher.client.post(`/communications/${strike}/paper-reads`, {
          userIds: [s.otherTeacher.userId],
        }),
      ),
    ).toEqual([403, 'not_your_communication']);
    // The recipient sees it recorded, and the register no longer asks.
    const mine = (await s.otherTeacher.client.get(`/communications/${strike}`)).json();
    expect(mine).toMatchObject({ readAt: null, readOnPaperAt: expect.any(String), askRead: false });
  });

  it('counts the register and the paper apart, and reminds nobody who signed', async () => {
    const receipts = (await dsga.get(`/communications/${strike}/receipts`)).json();
    expect(receipts).toMatchObject({
      total: 2,
      read: 2,
      readInRegister: 1,
      readOnPaper: 1,
      unread: 0,
      channel: 'both',
      missing: [],
    });
    expect(
      receipts.recipients.map((r: { displayName: string; where: string }) => [
        r.displayName,
        r.where,
      ]),
    ).toEqual([
      ['Prof. Bianchi', 'paper'],
      ['Prof. Rossi', 'register'],
    ]);
    expect((await dsga.post(`/communications/${strike}/remind`)).json()).toEqual({ notified: 0 });
  });

  it('cancels a wrong «firmato sul foglio» with a reason, never deleting it', async () => {
    const path = `/communications/${strike}/paper-reads/${s.otherTeacher.userId}/cancel`;
    expect((await dsga.post(path, {})).statusCode).toBe(400);
    expect((await dsga.post(path, { reason: 'Firma di un omonimo' })).statusCode).toBe(201);
    expect(error(await dsga.post(path, { reason: 'Ancora' }))).toEqual([
      404,
      'paper_read_not_found',
    ]);
    const receipts = (await dsga.get(`/communications/${strike}/receipts`)).json();
    expect(receipts).toMatchObject({ read: 1, readOnPaper: 0, unread: 1 });
    expect((await dsga.post(`/communications/${strike}/remind`)).json()).toEqual({ notified: 1 });
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'communication.paper_read_cancel'), eq(auditLog.targetId, strike)),
      );
    expect(audit.map((r) => r.details)).toMatchObject([
      { userId: s.otherTeacher.userId, reason: 'Firma di un omonimo' },
    ]);
    // Signed again on a new sheet: recorded anew.
    expect(
      (
        await dsga.post(`/communications/${strike}/paper-reads`, {
          userIds: [s.otherTeacher.userId],
        })
      ).json().recorded,
    ).toEqual([s.otherTeacher.userId]);
  });

  it('adds the strike adhesions collected on paper, counted apart', async () => {
    expect(
      (
        await dsga.post(`/communications/${strike}/paper-adhesions`, {
          answers: [{ userId: s.otherTeacher.userId, choice: 'not_join' }],
        })
      ).json(),
    ).toEqual({ recorded: 1 });
    await s.teacher.client.post(`/communications/${strike}/adhesion`, { choice: 'join' });
    expect(
      error(
        await dsga.post(`/communications/${strike}/paper-adhesions`, {
          answers: [{ userId: s.otherTeacher.userId, choice: 'maybe' }],
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    // Who strikes is reserved: the students office does not record it.
    const studentsOffice = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    expect(
      error(
        await studentsOffice.client.post(`/communications/${strike}/paper-adhesions`, {
          answers: [{ userId: s.otherTeacher.userId, choice: 'join' }],
        }),
      ),
    ).toEqual([403, 'staff_admin_required']);
    const adhesions = (await principal.get(`/communications/${strike}/adhesions`)).json();
    expect(adhesions).toMatchObject({
      summary: { join: 1, notJoin: 1, undecided: 0, noAnswer: 0 },
      channel: 'both',
      byChannel: {
        register: { join: 1, notJoin: 0, undecided: 0 },
        paper: { join: 0, notJoin: 1, undecided: 0 },
      },
    });
    expect(
      adhesions.recipients.map((r: { displayName: string; where: string }) => [
        r.displayName,
        r.where,
      ]),
    ).toEqual([
      ['Prof. Bianchi', 'paper'],
      ['Prof. Rossi', 'register'],
    ]);
    // The sheet tells who declared in the register, never what.
    const sheet = (await dsga.get(`/communications/${strike}/sheet`)).json();
    expect(sheet.rows.map((r: { answeredInRegister: boolean }) => r.answeredInRegister)).toEqual([
      false,
      true,
    ]);
  });

  it('has no sheet for a plain communication', async () => {
    const note = await created(
      s.teacher.client.post('/communications', {
        title: 'Materiale per il laboratorio',
        body: 'Portare il camice.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      }),
    );
    expect(
      error(
        await s.teacher.client.post(`/communications/${note}/paper-reads`, {
          userIds: [s.parent.userId],
        }),
      ),
    ).toEqual([422, 'not_a_circular']);
    expect(error(await s.teacher.client.get(`/communications/${note}/sheet`))).toEqual([
      422,
      'not_a_circular',
    ]);
  });

  it('keeps the scanned sheet to the office', async () => {
    const query = `ownerKind=circular_sheet&ownerId=${strike}`;
    expect((await dsga.get(`/attachments?${query}`)).statusCode).toBe(200);
    expect(error(await s.teacher.client.get(`/attachments?${query}`))).toEqual([
      403,
      'attachment_access_denied',
    ]);
  });

  it('with paper only, the register does not ask the recipient', async () => {
    await choose('paper', 'paper');
    const id = await publish('Assemblea sindacale', { adhesion: { kind: 'union_assembly' } });
    const mine = (await s.teacher.client.get(`/communications/${id}`)).json();
    expect(mine).toMatchObject({ askRead: false, adhesion: { inRegister: false } });
    expect(error(await s.teacher.client.post(`/communications/${id}/read`))).toEqual([
      422,
      'read_on_paper',
    ]);
    expect(
      error(await s.teacher.client.post(`/communications/${id}/adhesion`, { choice: 'join' })),
    ).toEqual([422, 'adhesion_on_paper']);
    expect(
      (await dsga.post(`/communications/${id}/paper-reads`, { userIds: [s.teacher.userId] })).json()
        .recorded,
    ).toEqual([s.teacher.userId]);
    expect(
      error(
        await dsga.post(`/communications/${id}/paper-adhesions`, {
          answers: [{ userId: s.teacher.userId, choice: 'undecided' }],
        }),
      ),
    ).toEqual([422, 'choice_not_allowed']);
    expect((await dsga.get(`/communications/${id}/receipts`)).json()).toMatchObject({
      channel: 'paper',
      readOnPaper: 1,
    });
  });

  it('with the register only, the sheet is a plain list and paper is refused', async () => {
    await choose('register', 'register');
    expect(
      error(
        await dsga.post(`/communications/${strike}/paper-reads`, { userIds: [s.teacher.userId] }),
      ),
    ).toEqual([422, 'paper_not_used']);
    expect(
      error(
        await dsga.post(`/communications/${strike}/paper-adhesions`, {
          answers: [{ userId: s.teacher.userId, choice: 'join' }],
        }),
      ),
    ).toEqual([422, 'paper_not_used']);
    expect((await dsga.get(`/communications/${strike}/sheet`)).json()).toMatchObject({
      signature: false,
      choices: [],
    });
    // A signature recorded on paper before the change no longer counts; the register's stays.
    expect((await dsga.get(`/communications/${strike}/receipts`)).json()).toMatchObject({
      read: 1,
      readInRegister: 1,
      readOnPaper: 0,
    });
  });
});
