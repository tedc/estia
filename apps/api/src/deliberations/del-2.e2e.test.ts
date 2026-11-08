import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

// Attendance by agenda item: a member who leaves (or arrives) during the meeting does not count
// in the quorum of the deliberations of the items they missed. Proposed: the attendance entries of
// `POST /body-meetings/:id/attendance` take `leftBeforeAgendaItemId` / `arrivedAtAgendaItemId`
// (optional); each deliberation computes its present count from them (`presentCount` of the
// deliberation, as today), and the minutes draft says who left and when.
// Permission tests that must stay green: apps/api/src/deliberations/deliberations.e2e.test.ts
// (`body_role_required`, `not_a_member`), apps/api/src/bodies/bodies.e2e.test.ts.
describe.skipIf(!HAS_TEST_DATABASE)('deliberations: attendance by agenda item (DEL-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const agenda: string[] = [];
  const vote = (item: number, votes: [number, number, number]) =>
    s.secretary.post(`/body-meetings/${ids.meeting}/deliberations`, {
      agendaItemId: agenda[item],
      title: `Delibera sul punto ${item + 1}`,
      text: 'Il collegio dei docenti, sentita la relazione, delibera quanto segue.',
      votesFor: votes[0],
      votesAgainst: votes[1],
      abstentions: votes[2],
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
        agenda: ['Piano annuale delle attività', 'Viaggi di istruzione'],
        notify: false,
      }),
    );
    // Another meeting of the same body: its items are not this meeting's.
    const other = await created(
      s.secretary.post(`/bodies/${ids.board}/meetings`, {
        scheduledAt: inDays(20),
        place: 'Aula magna',
        agenda: ['Calendario degli scrutini', 'Varie ed eventuali'],
        notify: false,
      }),
    );
    ids.otherItem = (await s.secretary.get(`/body-meetings/${other}`)).json().agenda[1].id;
    const detail = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    agenda.push(...detail.agenda.map((a: { id: string }) => a.id));
    const attendance: string[] = detail.attendance.map((a: { id: string }) => a.id);
    // Five members, three present; one of them leaves before the second item.
    await created(
      s.secretary.post(`/body-meetings/${ids.meeting}/attendance`, {
        entries: attendance.map((attendanceId, i) => ({
          attendanceId,
          present: i < 3,
          ...(i === 2 ? { leftBeforeAgendaItemId: agenda[1] } : {}),
        })),
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('counts who was there for each item', async () => {
    const first = (await vote(0, [3, 0, 0])).json();
    expect(first).toMatchObject({ number: 1, outcome: 'approved' });
    const read = (await s.secretary.get(`/deliberations/${first.id}`)).json();
    expect(read).toMatchObject({ presentCount: 3, membersCount: 5 });
    // Two left of five: no quorum for the second item.
    expect(error(await vote(1, [2, 0, 0]))).toEqual([422, 'quorum_not_reached']);
    expect(error(await vote(1, [3, 0, 0]))).toEqual([422, 'quorum_not_reached']);
  });

  it('gives the present count of each item in the meeting', async () => {
    const meeting = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    expect(meeting.agenda.map((a: { presentCount: number }) => a.presentCount)).toEqual([3, 2]);
    expect(
      meeting.attendance.filter(
        (a: { leftBeforeAgendaItemId: string | null }) => a.leftBeforeAgendaItemId === agenda[1],
      ),
    ).toHaveLength(1);
  });

  it('refuses movements that do not hold', async () => {
    const detail = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    const [first, second] = detail.attendance.map((a: { id: string }) => a.id);
    const post = (entry: Record<string, unknown>) =>
      s.secretary.post(`/body-meetings/${ids.meeting}/attendance`, { entries: [entry] });
    expect(
      error(await post({ attendanceId: first, present: true, leftBeforeAgendaItemId: agenda[0] })),
    ).toEqual([422, 'left_before_first_item']);
    expect(
      error(await post({ attendanceId: second, present: false, arrivedAtAgendaItemId: agenda[1] })),
    ).toEqual([422, 'movement_needs_present']);
    expect(
      error(
        await post({
          attendanceId: first,
          present: true,
          leftBeforeAgendaItemId: ids.otherItem,
        }),
      ),
    ).toEqual([400, 'agenda_item_not_in_meeting']);
  });

  it('says in the minutes who left and before which item', async () => {
    await created(s.secretary.post(`/body-meetings/${ids.meeting}/minutes`, {}));
    const meeting = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
    expect(meeting.minutes[0].body).toMatch(/esce prima del punto 2/);
  });
});
