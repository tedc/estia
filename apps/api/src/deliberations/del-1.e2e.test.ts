import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

// A secret vote (votes about people, as the regulations of the body say): the field
// `voting: 'open' | 'secret'` (default open) in the deliberation, with the totals only, plus blank
// and invalid ballots; no chair's casting vote (`chair_vote_not_allowed`): a tie is rejected,
// whatever the tie rule. The minutes draft says «a scrutinio segreto». When a vote must be secret
// is «Da verificare» (D.Lgs. 297/1994 and the body's regulations): a decision in decisions.md.
// Permission tests that must stay green: apps/api/src/deliberations/deliberations.e2e.test.ts
// (`body_role_required`, `not_a_member`).
describe.skipIf(!HAS_TEST_DATABASE)('deliberations: the secret vote (DEL-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const agenda: string[] = [];
  const vote = (item: number, extra: Record<string, unknown>) =>
    s.secretary.post(`/body-meetings/${ids.meeting}/deliberations`, {
      agendaItemId: agenda[item],
      title: `Delibera sul punto ${item + 1}`,
      text: 'Il collegio dei docenti, a scrutinio segreto, delibera quanto segue.',
      voting: 'secret',
      ...extra,
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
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
        agenda: ['Comitato di valutazione', 'Tutor dei neoassunti', 'Commissione elettorale'],
        notify: false,
      }),
    );
    const detail = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    agenda.push(...detail.agenda.map((a: { id: string }) => a.id));
    await created(
      s.secretary.post(`/body-meetings/${ids.meeting}/attendance`, {
        entries: detail.attendance.map((a: { id: string }) => ({
          attendanceId: a.id,
          present: true,
        })),
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records only the totals, blank and invalid ballots included', async () => {
    expect(
      error(
        await vote(0, {
          votesFor: 3,
          votesAgainst: 1,
          abstentions: 0,
          blankBallots: 1,
          invalidBallots: 1,
        }),
      ),
    ).toEqual([422, 'votes_exceed_present']);
    const first = (
      await vote(0, {
        votesFor: 3,
        votesAgainst: 1,
        abstentions: 0,
        blankBallots: 1,
        invalidBallots: 0,
      })
    ).json();
    expect(first).toMatchObject({ number: 1, outcome: 'approved' });
    ids.secret = first.id;
    const detail = (await s.teacher.client.get(`/deliberations/${first.id}`)).json();
    expect(detail).toMatchObject({ voting: 'secret', blankBallots: 1, invalidBallots: 0 });
  });

  it('goes on the albo saying it was secret, with its blank and invalid ballots', async () => {
    const published = await s.secretary.post(`/albo/deliberations/${ids.secret}`);
    expect(published.statusCode).toBe(201);
    const notice = (await s.secretary.get(`/albo/notices/${published.json().id}`)).json();
    const file = await h.app.inject({
      method: 'GET',
      url: `/public/schools/TEST${s.schoolId.slice(-8)}/files/${notice.documentAttachmentId}`,
    });
    expect(file.statusCode).toBe(200);
    expect(file.body).toContain(
      'A scrutinio segreto: favorevoli 3, contrari 1, astenuti 0, schede bianche 1, schede nulle 0.',
    );
  });

  it('has no casting vote of the chair: a tie is rejected', async () => {
    expect(
      error(await vote(1, { votesFor: 2, votesAgainst: 2, abstentions: 1, chairVote: 'for' })),
    ).toEqual([400, 'chair_vote_not_allowed']);
    const tie = (await vote(1, { votesFor: 2, votesAgainst: 2, abstentions: 1 })).json();
    expect(tie).toMatchObject({ outcome: 'rejected' });
    await created(s.secretary.post(`/body-meetings/${ids.meeting}/minutes`, {}));
    const meeting = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    expect(meeting.minutes[0].body).toContain('a scrutinio segreto');
  });

  it('counts blank ballots against only when the school regulations say so', async () => {
    expect(
      error(
        await vote(2, {
          voting: 'open',
          votesFor: 2,
          votesAgainst: 1,
          abstentions: 0,
          blankBallots: 2,
        }),
      ),
    ).toEqual([400, 'ballots_not_allowed']);
    const principal = await addMember(s, 'principal', 'Dirigente');
    const settings = (await principal.client.get('/school/deliberation-settings')).json();
    expect(settings.blankBallotsRule).toBe('not_counted');
    await created(
      principal.client.post('/school/deliberation-settings', {
        allMembersFor: settings.allMembersFor,
        tieRule: settings.tieRule,
        blankBallotsRule: 'counted',
      }),
    );
    // Left out by a client that does not know it: the choice stays.
    await created(
      principal.client.post('/school/deliberation-settings', {
        allMembersFor: settings.allMembersFor,
        tieRule: settings.tieRule,
      }),
    );
    expect((await principal.client.get('/school/deliberation-settings')).json()).toMatchObject({
      blankBallotsRule: 'counted',
    });
    const counted = (
      await vote(2, { votesFor: 2, votesAgainst: 1, abstentions: 0, blankBallots: 2 })
    ).json();
    expect(counted).toMatchObject({ outcome: 'rejected' });
  });
});
