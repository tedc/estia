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

/** A conversation between a teacher and a family: read receipts, hours, reports, no strangers. */
describe.skipIf(!HAS_TEST_DATABASE)('school–family messages, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let stranger: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const always = { weekdays: [1, 2, 3, 4, 5, 6, 7], from: '00:00', to: '23:59' };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    stranger = await addMember(s, 'guardian', 'Altro genitore');
    await created(principal.client.post('/school/messaging-settings', always));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('shows the messaging hours in force to everyone in the school (WEBAPI-18)', async () => {
    for (const client of [s.teacher.client, s.parent.client])
      expect((await client.get('/school/messaging-settings')).json()).toEqual(always);
  });

  it('is started by the family with a teacher of the class, never with another family', async () => {
    const start = (client: Client, staffId: string) =>
      client.post('/conversations', {
        studentId: s.studentId,
        staffId,
        subject: 'Verifica di storia dell’arte',
        body: 'Buongiorno, Giulia era assente: quando recupera la verifica?',
      });
    expect(error(await start(s.parent.client, s.otherTeacher.userId))).toEqual([
      403,
      'staff_not_concerned',
    ]);
    expect(error(await start(s.parent.client, stranger.userId))).toEqual([
      403,
      'staff_not_concerned',
    ]);
    expect(error(await start(stranger.client, s.teacher.userId))).toEqual([
      403,
      'family_not_concerned',
    ]);
    ids.conversation = await created(start(s.parent.client, s.teacher.userId));
  });

  it('keeps the read receipt of each message and hides it from strangers', async () => {
    const [summary] = (await s.teacher.client.get('/me/conversations')).json();
    expect(summary).toMatchObject({ id: ids.conversation, unread: 1, studentName: 'Giulia Verdi' });
    const conversation = (await s.teacher.client.get(`/conversations/${ids.conversation}`)).json();
    const first = conversation.messages[0];
    expect(first.readAt).toBeNull();
    await created(s.teacher.client.post(`/messages/${first.id}/read`, {}));
    ids.reply = await created(
      s.teacher.client.post(`/conversations/${ids.conversation}/messages`, {
        body: 'La recupera giovedì alla seconda ora.',
      }),
    );
    const forParent = (await s.parent.client.get(`/conversations/${ids.conversation}`)).json();
    expect(forParent.messages[0].readBy).toHaveLength(1);
    expect(forParent.messages[1]).toMatchObject({
      body: 'La recupera giovedì alla seconda ora.',
      readAt: null,
    });
    expect(error(await stranger.client.get(`/conversations/${ids.conversation}`))).toEqual([
      404,
      'conversation_not_found',
    ]);
    expect(error(await principal.client.get(`/conversations/${ids.conversation}`))).toEqual([
      404,
      'conversation_not_found',
    ]);
  });

  it('refuses writing outside the hours the school allows', async () => {
    const today = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome',
      weekday: 'short',
    }).format(new Date());
    const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(today) + 1;
    await created(
      principal.client.post('/school/messaging-settings', {
        weekdays: [1, 2, 3, 4, 5, 6, 7].filter((d) => d !== weekday),
        from: '00:00',
        to: '23:59',
      }),
    );
    expect(
      error(
        await s.parent.client.post(`/conversations/${ids.conversation}/messages`, {
          body: 'Grazie!',
        }),
      ),
    ).toEqual([422, 'outside_messaging_hours']);
    await created(principal.client.post('/school/messaging-settings', always));
  });

  it('is reported to the presidenza, who then reads it and handles the report', async () => {
    await created(
      s.parent.client.post(`/messages/${ids.reply}/report`, {
        reason: 'Vorrei un parere della dirigenza',
      }),
    );
    const [report] = (await principal.client.get('/message-reports')).json();
    expect(report).toMatchObject({ conversationId: ids.conversation, handledAt: null });
    expect((await principal.client.get(`/conversations/${ids.conversation}`)).statusCode).toBe(200);
    // Reading is not writing: the presidenza is not a participant.
    expect(
      error(
        await principal.client.post(`/conversations/${ids.conversation}/messages`, {
          body: 'Intervengo',
        }),
      ),
    ).toEqual([403, 'not_a_participant']);
    await created(
      principal.client.post(`/message-reports/${report.id}/handle`, {
        outcome: 'Chiarito con la famiglia',
      }),
    );
    expect(
      error(
        await principal.client.post(`/message-reports/${report.id}/handle`, { outcome: 'Ancora' }),
      ),
    ).toEqual([422, 'report_handled']);
  });

  // TEST-1: who must be refused.
  it('keeps the reports to the presidenza and a conversation to its participants', async () => {
    expect(error(await s.teacher.client.get('/message-reports'))).toEqual([403, 'role_required']);
    const [report] = (await principal.client.get('/message-reports')).json();
    expect(
      error(
        await s.teacher.client.post(`/message-reports/${report.id}/handle`, {
          outcome: 'Chiuso dal docente',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await stranger.client.post(`/conversations/${ids.conversation}/messages`, {
          body: 'Mi intrometto',
        }),
      ),
    ).toEqual([404, 'conversation_not_found']);
  });
});
