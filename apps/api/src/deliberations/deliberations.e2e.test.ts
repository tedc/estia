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

/** The teachers' board: quorum, open votes, numbered deliberations, the acts they authorise. */
describe.skipIf(!HAS_TEST_DATABASE)('deliberations, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const agenda: string[] = [];
  const vote = (item: number, votes: [number, number, number], extra = {}) =>
    s.secretary.post(`/body-meetings/${ids.meeting}/deliberations`, {
      agendaItemId: agenda[item],
      title: `Delibera sul punto ${item + 1}`,
      text: 'Il collegio dei docenti, sentita la relazione, delibera quanto segue.',
      votesFor: votes[0],
      votesAgainst: votes[1],
      abstentions: votes[2],
      ...extra,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    for (const name of ['Prof. Neri', 'Prof.ssa Gialli', 'Prof. Blu'])
      await addMember(s, 'teacher', name);
    ids.board = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'teachers_board',
        name: 'Collegio dei docenti',
      }),
    );
    ids.meeting = await created(
      s.secretary.post(`/bodies/${ids.board}/meetings`, {
        scheduledAt: inDays(10),
        place: 'Aula magna',
        agenda: ['Adozione dei libri di testo', 'Deroghe e limite delle verifiche', 'Varie'],
        notify: false,
      }),
    );
    const detail = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    agenda.push(...detail.agenda.map((a: { id: string }) => a.id));
    ids.attendance = JSON.stringify(detail.attendance.map((a: { id: string }) => a.id));
  });

  afterAll(async () => {
    await h?.close();
  });

  const attend = (present: number) => {
    const all: string[] = JSON.parse(ids.attendance as string);
    return created(
      s.secretary.post(`/body-meetings/${ids.meeting}/attendance`, {
        entries: all.map((attendanceId, i) => ({ attendanceId, present: i < present })),
      }),
    );
  };

  it('refuses without the quorum, with more voters than present, or by a non-chair', async () => {
    expect(JSON.parse(ids.attendance as string)).toHaveLength(5);
    expect(error(await vote(0, [3, 0, 0]))).toEqual([422, 'quorum_not_reached']);
    await attend(2);
    expect(error(await vote(0, [2, 0, 0]))).toEqual([422, 'quorum_not_reached']);
    await attend(4);
    expect(error(await vote(0, [3, 1, 1]))).toEqual([422, 'votes_exceed_present']);
    expect(
      error(
        await s.teacher.client.post(`/body-meetings/${ids.meeting}/deliberations`, {
          agendaItemId: agenda[0],
          title: 'Libri',
          text: 'Il collegio delibera i libri di testo.',
          votesFor: 3,
          votesAgainst: 0,
          abstentions: 0,
        }),
      ),
    ).toEqual([403, 'body_role_required']);
  });

  it('numbers the deliberations 1, 2, 3, the chair breaking a tie', async () => {
    const first = (await vote(0, [3, 1, 0])).json();
    expect(first).toMatchObject({ number: 1, outcome: 'approved' });
    expect(first.reference).toMatch(/^Delibera n\. 1 del \d\d\/\d\d\/\d{4}$/);
    ids.books = first.id;
    expect(error(await vote(1, [2, 2, 0]))).toEqual([422, 'chair_vote_required']);
    const second = (await vote(1, [2, 2, 0], { chairVote: 'for' })).json();
    expect(second).toMatchObject({ number: 2, outcome: 'approved' });
    ids.derogations = second.id;
    const third = (await vote(2, [1, 2, 1])).json();
    expect(third).toMatchObject({ number: 3, outcome: 'rejected' });
    ids.rejected = third.id;
    const register = (await s.teacher.client.get(`/bodies/${ids.board}/deliberations`)).json();
    expect(register.map((d: { number: number }) => d.number)).toEqual([1, 2, 3]);
    expect(register[1]).toMatchObject({ decidedByChair: true, presentCount: 4, membersCount: 5 });
    expect(error(await s.parent.client.get(`/bodies/${ids.board}/deliberations`))).toEqual([
      403,
      'not_a_member',
    ]);
    await created(s.secretary.post(`/body-meetings/${ids.meeting}/minutes`, {}));
    const meeting = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    expect(meeting.minutes[0].body).toContain('Delibera n. 2 del');
    expect(meeting.minutes[0].body).toContain('prevale il voto del presidente');
    await created(s.secretary.post(`/body-meetings/${ids.meeting}/minutes/1/approve`, {}));
    // Once the minutes are approved, no deliberation is added to that meeting.
    expect(error(await vote(2, [3, 0, 0]))).toEqual([422, 'minutes_approved']);
  });

  it('is cited by the adoption of a textbook, only when approved', async () => {
    const adoption = await created(
      s.teacher.client.post('/textbook-adoptions', {
        schoolYearId: s.yearId,
        level: 4,
        section: 'B',
        subjectId: s.subjectId,
        kind: 'new_adoption',
        isbn: '9788808182272',
        title: 'Arte nel tempo',
        authors: 'Autori Vari',
        publisher: 'Editore di prova',
      }),
    );
    const decide = (deliberationId: string) =>
      principal.client.post(`/textbook-adoptions/${adoption}/decide`, {
        status: 'approved',
        decidedOn: '2027-05-15',
        deliberationId,
      });
    expect(error(await decide(ids.rejected as string))).toEqual([422, 'deliberation_not_approved']);
    await created(decide(ids.books as string));
    const [book] = (
      await s.teacher.client.get(`/textbook-adoptions?schoolYearId=${s.yearId}`)
    ).json();
    expect(book.decisionDeliberationId).toBe(ids.books);
    expect(book.decisionReference).toMatch(/^Delibera n\. 1 del /);
    const detail = (await s.teacher.client.get(`/deliberations/${ids.books}`)).json();
    expect(detail.links).toMatchObject([{ kind: 'textbook_adoption', targetId: adoption }]);
  });

  it('authorises the limits on assessments and a derogation, then is annulled', async () => {
    const limits = { maxPerDay: 1, maxPerWeek: 4, deliberationId: ids.derogations };
    expect(error(await s.teacher.client.post('/school/assessment-limits', limits))).toEqual([
      403,
      'role_required',
    ]);
    expect((await s.teacher.client.get('/school/assessment-limits')).json()).toMatchObject({
      deliberation: null,
    });
    await created(principal.client.post('/school/assessment-limits', limits));
    // In force, with the deliberation that set them (WEBAPI-18).
    expect((await s.teacher.client.get('/school/assessment-limits')).json()).toEqual({
      maxPerDay: 1,
      maxPerWeek: 4,
      deliberation: {
        id: ids.derogations,
        reference: expect.stringMatching(/^Delibera n\. \d+ del /),
        title: expect.any(String),
      },
    });
    expect(error(await s.parent.client.get('/school/assessment-limits'))).toEqual([
      403,
      'role_required',
    ]);
    const permission = await created(
      principal.client.post('/standing-permissions', {
        studentId: s.studentId,
        kind: 'early_exit',
        weekdays: [5],
        clockTime: '12:10',
        startsOn: '2026-10-01',
        endsOn: '2027-06-10',
        reason: 'Trasporto extraurbano',
        countsAsDerogation: true,
        deliberationId: ids.derogations,
      }),
    );
    const detail = (await s.teacher.client.get(`/deliberations/${ids.derogations}`)).json();
    expect(detail.links.map((l: { kind: string; targetId: string }) => l.kind).sort()).toEqual([
      'assessment_limits',
      'standing_permission',
    ]);
    expect(detail.links.some((l: { targetId: string }) => l.targetId === permission)).toBe(true);
    await created(
      s.secretary.post(`/deliberations/${ids.derogations}/cancel`, { reason: 'Errore di voto' }),
    );
    expect(error(await principal.client.post('/school/assessment-limits', limits))).toEqual([
      422,
      'deliberation_annulled',
    ]);
    const register = (await s.teacher.client.get(`/bodies/${ids.board}/deliberations`)).json();
    expect(register.map((d: { number: number }) => d.number)).toEqual([1, 2, 3]);
    expect(register[1].cancellation.reason).toBe('Errore di voto');
  });

  it('goes on the albo in one step, once, approved only', async () => {
    expect(error(await s.teacher.client.post(`/albo/deliberations/${ids.books}`))).toEqual([
      403,
      'albo_publish_required',
    ]);
    expect(error(await s.secretary.post(`/albo/deliberations/${ids.rejected}`))).toEqual([
      422,
      'deliberation_not_approved',
    ]);
    const published = await s.secretary.post(`/albo/deliberations/${ids.books}`);
    expect(published.statusCode).toBe(201);
    const notice = (await s.secretary.get(`/albo/notices/${published.json().id}`)).json();
    expect(notice).toMatchObject({ kind: 'deliberation', deliberationId: ids.books });
    expect(notice.subject).toMatch(/^Delibera n\. 1 del /);
    expect(notice.documentAttachmentId).toBeTruthy();
    expect(error(await s.secretary.post(`/albo/deliberations/${ids.books}`))).toEqual([
      422,
      'already_published',
    ]);
  });

  // TEST-1: who must be refused.
  it('hides a deliberation from families and lets only the chair annul it', async () => {
    expect(error(await s.parent.client.get(`/deliberations/${ids.books}`))).toEqual([
      403,
      'not_a_member',
    ]);
    expect(
      error(
        await s.teacher.client.post(`/deliberations/${ids.books}/cancel`, {
          reason: 'Errore di voto',
        }),
      ),
    ).toEqual([403, 'body_role_required']);
  });
});
