import { newId } from '@registro/domain';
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

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
/** Class council and department: elected representatives, convocations, attendance, minutes. */
describe.skipIf(!HAS_TEST_DATABASE)('collegial bodies, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let coordinator: { userId: string; client: Client };
  let stranger: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    coordinator = await addMember(s, 'teacher', 'Prof.ssa Gialli');
    stranger = await addMember(s, 'guardian', 'Altro genitore');
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: coordinator.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: coordinator.userId }),
    );
    ids.council = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'class_council',
        name: 'Consiglio della classe 4ª B',
        classGroupId: s.classId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records the election results and puts the elected in the council', async () => {
    const election = (drawn: number[]) =>
      s.secretary.post('/elections', {
        schoolYearId: s.yearId,
        bodyKind: 'class_council',
        classGroupId: s.classId,
        category: 'parent',
        seats: 2,
        heldOn: '2026-10-20',
        candidates: [
          { displayName: 'Mamma Verdi', userId: s.parent.userId, votes: 10 },
          { displayName: 'Carla Neri', votes: 4 },
          { displayName: 'Paolo Bruni', votes: 4 },
        ],
        drawn,
      });
    expect(error(await election([]))).toEqual([422, 'tie_needs_draw']);
    await created(election([2]));
    const reps = (
      await s.teacher.client.get(
        `/representatives?schoolYearId=${s.yearId}&classGroupId=${s.classId}`,
      )
    ).json();
    expect(reps.map((r: { displayName: string }) => r.displayName)).toEqual([
      'Mamma Verdi',
      'Paolo Bruni',
    ]);
    // Votes and links to the students of the elected are for the staff, not for every family.
    expect(error(await s.parent.client.get(`/representatives?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
    const members = (await s.teacher.client.get(`/bodies/${ids.council}/members`)).json();
    expect(
      members
        .map((m: { displayName: string; role: string }) => `${m.displayName}:${m.role}`)
        .sort(),
    ).toEqual([
      'Mamma Verdi:parent_rep',
      'Paolo Bruni:parent_rep',
      'Prof. Rossi:teacher',
      'Prof.ssa Gialli:chair',
    ]);
  });

  it('is convened by its chair with notice and an agenda, and the members are invited', async () => {
    const meeting = (extra: Record<string, unknown> = {}) => ({
      scheduledAt: inDays(10),
      place: 'Aula 12',
      agenda: ['Andamento didattico e disciplinare', 'Proposte di uscite'],
      ...extra,
    });
    expect(
      error(await s.teacher.client.post(`/bodies/${ids.council}/meetings`, meeting())),
    ).toEqual([403, 'body_role_required']);
    expect(
      error(
        await coordinator.client.post(
          `/bodies/${ids.council}/meetings`,
          meeting({ scheduledAt: inDays(1) }),
        ),
      ),
    ).toEqual([422, 'notice_too_short']);
    ids.meeting = await created(
      coordinator.client.post(`/bodies/${ids.council}/meetings`, meeting()),
    );
    const forParent = (await s.parent.client.get(`/body-meetings/${ids.meeting}`)).json();
    expect(forParent.agenda.map((a: { title: string }) => a.title)).toHaveLength(2);
    expect(forParent.attendance).toHaveLength(4);
    const [notice] = (await s.parent.client.get('/me/communications')).json();
    expect(notice.title).toBe('Convocazione: Consiglio della classe 4ª B');
    expect(error(await stranger.client.get(`/body-meetings/${ids.meeting}`))).toEqual([
      404,
      'body_meeting_not_found',
    ]);
  });

  it('takes the attendance, drafts and approves the minutes, then freezes', async () => {
    const detail = (await coordinator.client.get(`/body-meetings/${ids.meeting}`)).json();
    await created(
      coordinator.client.post(`/body-meetings/${ids.meeting}/attendance`, {
        entries: detail.attendance.map((a: { id: string; displayName: string }) => ({
          attendanceId: a.id,
          present: a.displayName !== 'Paolo Bruni',
          justified: a.displayName === 'Paolo Bruni',
        })),
      }),
    );
    await created(coordinator.client.post(`/body-meetings/${ids.meeting}/minutes`, {}));
    const after = (await s.parent.client.get(`/body-meetings/${ids.meeting}`)).json();
    expect(after.minutes[0].body).toContain('Assenti: Paolo Bruni (giustificato).');
    const attach = () =>
      coordinator.client.postBytes(
        `/attachments?ownerKind=meeting_minutes&ownerId=${after.minutes[0].id}&filename=allegato.pdf`,
        PDF,
      );
    const file = await created(attach());
    await created(coordinator.client.post(`/body-meetings/${ids.meeting}/minutes/1/approve`, {}));
    // Approved minutes are an act: their files are neither added nor withdrawn.
    expect(error(await attach())).toEqual([422, 'act_approved']);
    expect(
      error(await coordinator.client.post(`/attachments/${file}/withdraw`, { reason: 'errore' })),
    ).toEqual([422, 'act_approved']);
    expect(
      error(
        await coordinator.client.post(`/body-meetings/${ids.meeting}/attendance`, {
          entries: [{ attendanceId: detail.attendance[0].id, present: false }],
        }),
      ),
    ).toEqual([422, 'rule_violated']);
    // Held, with approved minutes, the meeting is not cancelled afterwards.
    expect(
      error(
        await coordinator.client.post(`/body-meetings/${ids.meeting}/cancel`, { reason: 'errore' }),
      ),
    ).toEqual([422, 'minutes_approved']);
    // In a cancelled meeting nothing is recorded.
    const other = await created(
      coordinator.client.post(`/bodies/${ids.council}/meetings`, {
        scheduledAt: inDays(20),
        place: 'Aula 12',
        agenda: ['Andamento didattico'],
      }),
    );
    await created(
      coordinator.client.post(`/body-meetings/${other}/cancel`, { reason: 'rinviata' }),
    );
    expect(error(await coordinator.client.post(`/body-meetings/${other}/minutes`, {}))).toEqual([
      422,
      'meeting_cancelled',
    ]);
  });

  it('never approves a version of the minutes while a newer one is being added', async () => {
    const held = await created(
      coordinator.client.post(`/bodies/${ids.council}/meetings`, {
        scheduledAt: inDays(30),
        place: 'Aula 12',
        agenda: ['Andamento didattico'],
      }),
    );
    await created(coordinator.client.post(`/body-meetings/${held}/minutes`, {}));
    const [approve, add] = await Promise.all([
      coordinator.client.post(`/body-meetings/${held}/minutes/1/approve`, {}),
      coordinator.client.post(`/body-meetings/${held}/minutes`, { body: 'Seconda stesura.' }),
    ]);
    // One wins, the other is refused: never an approved version 1 under a version 2.
    expect([approve.statusCode, add.statusCode].sort()).toEqual([201, 422]);
  });

  it('writes the minutes point by point of the agenda and gives the points back (WEBAPI-13)', async () => {
    const held = await created(
      coordinator.client.post(`/bodies/${ids.council}/meetings`, {
        scheduledAt: inDays(40),
        place: 'Aula 12',
        agenda: ['Andamento didattico', 'Proposte di uscite'],
      }),
    );
    const agenda: { id: string }[] = (await coordinator.client.get(`/body-meetings/${held}`)).json()
      .agenda;
    const [first, second] = agenda.map((a) => a.id);
    const url = `/body-meetings/${held}/minutes`;
    expect(
      error(await s.teacher.client.post(url, { points: [{ agendaItemId: first, text: 'Testo' }] })),
    ).toEqual([403, 'body_role_required']);
    expect(
      error(
        await coordinator.client.post(url, {
          points: [{ agendaItemId: newId('agendaItem'), text: 'Testo' }],
        }),
      ),
    ).toEqual([400, 'agenda_item_not_in_meeting']);
    expect(
      (await coordinator.client.post(url, { body: 'Un testo unico.', points: [] })).statusCode,
    ).toBe(400);
    await created(
      coordinator.client.post(url, {
        points: [
          { agendaItemId: second, text: 'Nessuna uscita proposta.' },
          { agendaItemId: first, text: 'Andamento regolare.' },
        ],
      }),
    );
    await created(coordinator.client.post(url, { body: 'Un verbale scritto in un testo unico.' }));
    const [byPoint, oneText] = (await s.parent.client.get(`/body-meetings/${held}`)).json().minutes;
    expect(byPoint.body).toBe(
      '## 1. Andamento didattico\n\nAndamento regolare.\n\n## 2. Proposte di uscite\n\nNessuna uscita proposta.',
    );
    expect(byPoint.points).toEqual([
      { agendaItemId: first, text: 'Andamento regolare.' },
      { agendaItemId: second, text: 'Nessuna uscita proposta.' },
    ]);
    // Minutes written as one text are not split: nothing lands under the wrong point.
    expect(oneText.points).toBeNull();
  });

  it('lets a department be chaired by the teacher the administration names', async () => {
    const department = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'department',
        name: 'Dipartimento di Storia dell’arte',
      }),
    );
    await created(
      s.secretary.post(`/bodies/${department}/members`, {
        userId: s.teacher.userId,
        displayName: 'Prof. Rossi',
        role: 'chair',
        startsOn: '2026-09-01',
      }),
    );
    await created(
      s.teacher.client.post(`/bodies/${department}/meetings`, {
        scheduledAt: inDays(7),
        place: 'Laboratorio',
        agenda: ['Prove comuni'],
      }),
    );
    expect(error(await s.otherTeacher.client.get(`/bodies/${department}/members`))).toEqual([
      403,
      'not_a_member',
    ]);
  });

  it('names in a body only people of the school', async () => {
    const other = await setUpSchool(h);
    expect(
      error(
        await s.secretary.post(`/bodies/${ids.council}/members`, {
          userId: other.parent.userId,
          displayName: 'Genitore di un’altra scuola',
          role: 'member',
          startsOn: '2026-10-01',
        }),
      ),
    ).toEqual([400, 'not_a_school_member']);
  });

  // TEST-1: who must be refused.
  it('keeps meetings and members to the body, elections to the administration', async () => {
    const outsider = await addMember(s, 'teacher', 'Prof. Estraneo');
    expect(error(await outsider.client.get(`/body-meetings/${ids.meeting}`))).toEqual([
      404,
      'body_meeting_not_found',
    ]);
    expect(error(await outsider.client.get(`/bodies/${ids.council}/members`))).toEqual([
      403,
      'not_a_member',
    ]);
    expect(
      error(
        await s.teacher.client.post('/elections', {
          schoolYearId: s.yearId,
          bodyKind: 'class_council',
          classGroupId: s.classId,
          category: 'parent',
          seats: 1,
          heldOn: '2026-10-20',
          candidates: [{ displayName: 'Carla Neri', votes: 4 }],
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
