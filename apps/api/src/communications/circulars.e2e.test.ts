import { addDays } from '@registro/domain';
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
import { todayInItaly } from '../common/access';

/** Circulars: drafted by the office, signed and numbered by the principal, acknowledged. */
describe.skipIf(!HAS_TEST_DATABASE)('circulars, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Client;
  let dsga: Client;
  let strike: string;
  const today = todayInItaly();
  const toTeachers = { scope: 'school', roles: ['teacher'] };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = (await addMember(s, 'principal', 'Dirigente Neri')).client;
    dsga = (await addMember(s, 'dsga', 'DSGA Gialli')).client;
  });

  afterAll(async () => {
    await h?.close();
  });

  const draft = (client: Client, title: string, extra: object = {}) =>
    client.post('/circulars', {
      title,
      body: 'Testo della circolare.',
      audience: toTeachers,
      ...extra,
    });

  it('lets the office draft a strike circular, not a teacher', async () => {
    strike = await created(
      draft(dsga, 'Sciopero del 30 ottobre', {
        ackDueOn: addDays(today, 3),
        adhesion: { kind: 'strike' },
      }),
    );
    expect(error(await draft(s.teacher.client, 'Mia circolare'))).toEqual([
      403,
      'circular_drafter_required',
    ]);
    expect(error(await draft(dsga, 'Scaduta', { ackDueOn: addDays(today, -1) }))).toEqual([
      400,
      'deadline_in_the_past',
    ]);
    // A draft reaches nobody yet.
    expect(error(await s.teacher.client.get(`/communications/${strike}`))).toEqual([
      404,
      'communication_not_found',
    ]);
    expect((await s.teacher.client.get('/me/communications')).json()).toEqual([]);
    const drafts = (await principal.get('/circulars/drafts')).json();
    expect(drafts).toMatchObject([
      {
        id: strike,
        authorName: 'DSGA Gialli',
        audience: toTeachers,
        adhesion: { kind: 'strike', dueOn: null },
      },
    ]);
  });

  it('keeps the signature to the principal', async () => {
    expect(error(await s.teacher.client.post(`/circulars/${strike}/publish`))).toEqual([
      403,
      'signer_required',
    ]);
    expect(error(await s.secretary.post(`/circulars/${strike}/publish`))).toEqual([
      403,
      'signer_required',
    ]);
    // A plain school-wide communication is still not for a teacher.
    expect(
      error(
        await s.teacher.client.post('/communications', {
          title: 'A tutti',
          body: 'Testo',
          audience: toTeachers,
        }),
      ),
    ).toEqual([403, 'admin_required']);
  });

  it('numbers the circulars 1, then 2, at publication', async () => {
    const first = await principal.post(`/circulars/${strike}/publish`);
    expect(first.statusCode).toBe(201);
    expect(first.json()).toMatchObject({ number: 1, schoolYearId: s.yearId, recipientCount: 2 });
    expect(error(await principal.post(`/circulars/${strike}/publish`))).toEqual([
      422,
      'already_published',
    ]);

    const discarded = await created(draft(s.secretary, 'Bozza sbagliata'));
    expect(
      (await s.secretary.post(`/communications/${discarded}/cancel`, { reason: 'Da rifare' }))
        .statusCode,
    ).toBe(201);
    expect(error(await principal.post(`/circulars/${discarded}/publish`))).toEqual([
      422,
      'draft_discarded',
    ]);

    const assembly = await created(
      draft(s.secretary, 'Assemblea sindacale', { adhesion: { kind: 'union_assembly' } }),
    );
    expect((await principal.post(`/circulars/${assembly}/publish`)).json()).toMatchObject({
      number: 2,
    });
  });

  it('never gives the same number twice, even when signing at the same time', async () => {
    const ids = await Promise.all(
      [1, 2, 3, 4].map((n) => created(draft(s.secretary, `Circolare parallela ${n}`))),
    );
    const responses = await Promise.all(
      ids.map((id) => principal.post(`/circulars/${id}/publish`)),
    );
    expect(responses.map((r) => r.statusCode)).toEqual([201, 201, 201, 201]);
    expect(responses.map((r) => r.json().number).sort()).toEqual([3, 4, 5, 6]);
    const register = (await dsga.get(`/circulars?schoolYearId=${s.yearId}`)).json();
    expect(register.map((c: { number: number }) => c.number)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(register[0]).toMatchObject({
      title: 'Sciopero del 30 ottobre',
      publishedBy: expect.any(String),
    });
    expect(error(await s.teacher.client.get(`/circulars?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'circular_drafter_required',
    ]);
  });

  it('asks the staff for the presa visione by a date and lists who is missing', async () => {
    const mine = (await s.teacher.client.get('/me/communications')).json();
    expect(mine.find((c: { id: string }) => c.id === strike)).toMatchObject({
      number: 1,
      ackDueOn: addDays(today, 3),
      adhesion: {
        kind: 'strike',
        choices: ['join', 'not_join', 'undecided'],
        dueOn: addDays(today, 4),
        myChoice: null,
      },
    });
    const before = (await dsga.get(`/communications/${strike}/receipts`)).json();
    expect(before).toMatchObject({
      total: 2,
      unread: 2,
      ackDueOn: addDays(today, 3),
      pastDue: false,
    });
    expect(before.missing.map((m: { displayName: string }) => m.displayName)).toEqual([
      'Prof. Bianchi',
      'Prof. Rossi',
    ]);
    await s.teacher.client.post(`/communications/${strike}/read`);
    const after = (await dsga.get(`/communications/${strike}/receipts`)).json();
    expect(after.missing.map((m: { displayName: string }) => m.displayName)).toEqual([
      'Prof. Bianchi',
    ]);
    expect((await dsga.post(`/communications/${strike}/remind`)).json()).toEqual({ notified: 1 });
    expect(error(await s.otherTeacher.client.get(`/communications/${strike}/receipts`))).toEqual([
      403,
      'not_your_communication',
    ]);
  });

  it('collects the strike declarations and sums them up', async () => {
    const answer = (client: Client, choice: string) =>
      client.post(`/communications/${strike}/adhesion`, { choice });
    expect((await answer(s.teacher.client, 'undecided')).statusCode).toBe(201);
    expect((await answer(s.teacher.client, 'join')).statusCode).toBe(201);
    expect((await answer(s.otherTeacher.client, 'not_join')).statusCode).toBe(201);
    expect(error(await answer(s.parent.client, 'join'))).toEqual([404, 'communication_not_found']);
    expect(error(await answer(s.teacher.client, 'maybe'))).toEqual([400, 'validation_failed']);

    const summary = (await principal.get(`/communications/${strike}/adhesions`)).json();
    expect(summary).toMatchObject({
      kind: 'strike',
      closed: false,
      summary: { join: 1, notJoin: 1, undecided: 0, noAnswer: 0 },
    });
    expect(
      summary.recipients.map((r: { displayName: string; choice: string }) => [
        r.displayName,
        r.choice,
      ]),
    ).toEqual([
      ['Prof. Bianchi', 'not_join'],
      ['Prof. Rossi', 'join'],
    ]);
    const mine = (await s.teacher.client.get(`/communications/${strike}`)).json();
    expect(mine.adhesion.myChoice).toBe('join');
    // Who strikes is read by the personnel matters only, never by the students office.
    const studentsOffice = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    expect(error(await studentsOffice.client.get(`/communications/${strike}/adhesions`))).toEqual([
      403,
      'staff_admin_required',
    ]);
    const staffOffice = await addMember(s, 'admin_assistant_staff', 'Ufficio personale');
    expect((await staffOffice.client.get(`/communications/${strike}/adhesions`)).statusCode).toBe(
      200,
    );
    // The office follows numbered circulars, not a teacher's message to the families.
    const note = await created(
      s.teacher.client.post('/communications', {
        title: 'Materiale per il laboratorio',
        body: 'Portare il camice.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      }),
    );
    expect(error(await staffOffice.client.get(`/communications/${note}/receipts`))).toEqual([
      403,
      'not_your_communication',
    ]);
  });

  it('admits only the choices of the kind of adhesion', async () => {
    const register = (await dsga.get(`/circulars?schoolYearId=${s.yearId}`)).json();
    const assembly = register.find((c: { number: number }) => c.number === 2).id;
    expect(
      error(
        await s.teacher.client.post(`/communications/${assembly}/adhesion`, {
          choice: 'undecided',
        }),
      ),
    ).toEqual([422, 'choice_not_allowed']);
    const plain = register.find((c: { number: number }) => c.number === 3).id;
    expect(
      error(await s.teacher.client.post(`/communications/${plain}/adhesion`, { choice: 'join' })),
    ).toEqual([422, 'no_adhesion_requested']);
  });

  it('addresses the classes of a plesso', async () => {
    const campusId = await created(s.secretary.post('/campuses', { name: 'Plesso di via Roma' }));
    const classId = await created(
      s.secretary.post('/classes', { schoolYearId: s.yearId, level: 3, section: 'C', campusId }),
    );
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: classId,
        subjectId: s.subjectId,
      }),
    );
    const id = await created(
      draft(dsga, 'Chiusura del plesso', {
        audience: { scope: 'campus', campusId, include: ['teachers', 'guardians'] },
      }),
    );
    expect((await principal.post(`/circulars/${id}/publish`)).json()).toMatchObject({
      number: 7,
      recipientCount: 1,
    });
    const mine = (await s.otherTeacher.client.get('/me/communications')).json();
    expect(mine[0]).toMatchObject({ title: 'Chiusura del plesso', scope: 'campus', campusId });
  });

  it('reaches the personnel of a plesso, not those of another', async () => {
    const roma = await created(s.secretary.post('/campuses', { name: 'Plesso di via Milano' }));
    const napoli = await created(s.secretary.post('/campuses', { name: 'Plesso di via Torino' }));
    const assistant = async (name: string, campusId: string) => {
      const member = await addMember(s, 'school_assistant', name);
      const members = (await s.secretary.get('/members')).json();
      const { membershipId } = members.find(
        (m: { userId: string; role: string }) =>
          m.userId === member.userId && m.role === 'school_assistant',
      );
      expect(
        error(await s.teacher.client.post(`/memberships/${membershipId}/campus`, { campusId })),
      ).toEqual([403, 'role_required']);
      await created(s.secretary.post(`/memberships/${membershipId}/campus`, { campusId }));
      return member;
    };
    const here = await assistant('Collaboratore Milano', roma);
    const there = await assistant('Collaboratore Torino', napoli);
    const id = await created(
      draft(dsga, 'Pulizie straordinarie del plesso', {
        audience: { scope: 'campus', campusId: roma, include: ['staff'] },
      }),
    );
    await created(principal.post(`/circulars/${id}/publish`));
    const titles = async (client: typeof here.client) =>
      (await client.get('/me/communications')).json().map((c: { title: string }) => c.title);
    expect(await titles(here.client)).toContain('Pulizie straordinarie del plesso');
    expect(await titles(there.client)).not.toContain('Pulizie straordinarie del plesso');
  });

  it('registers the signed circular in the protocol, outgoing, with its number', async () => {
    const id = await created(draft(dsga, 'Calendario dei consigli di classe'));
    const signed = (await principal.post(`/circulars/${id}/publish`)).json();
    expect(signed.protocolSignature).toMatch(/^\d{7}\/\d{4}$/);
    const year = signed.protocolSignature.split('/')[1];
    const entries = (await dsga.get(`/protocol/entries?year=${year}`)).json();
    expect(entries.find((e: { circularId: string | null }) => e.circularId === id)).toMatchObject({
      direction: 'outgoing',
      signature: signed.protocolSignature,
      subject: `Circolare n. ${signed.number}: Calendario dei consigli di classe`,
    });
  });

  // TEST-1: who must be refused.
  it('keeps the drafts and the reminders to who writes the circulars', async () => {
    expect(error(await s.teacher.client.get('/circulars/drafts'))).toEqual([
      403,
      'circular_drafter_required',
    ]);
    expect(error(await s.teacher.client.post(`/communications/${strike}/remind`))).toEqual([
      403,
      'not_your_communication',
    ]);
  });
});
