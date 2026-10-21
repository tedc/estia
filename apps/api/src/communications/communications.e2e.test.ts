import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** Every recipient's acknowledgement is tracked: the author knows who has not read. */
describe.skipIf(!HAS_TEST_DATABASE)('communications with read receipts, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let circular: string;
  let classNotice: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the administration publish a circular to every guardian', async () => {
    const response = await s.secretary.post('/communications', {
      title: 'Sciopero del 30 ottobre',
      body: 'Le lezioni potrebbero non essere garantite.',
      audience: { scope: 'school', roles: ['guardian'] },
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ recipientCount: 1 });
    circular = response.json().id;
  });

  it('lets a teacher write to their class, not to the whole school', async () => {
    const response = await s.teacher.client.post('/communications', {
      title: 'Uscita al museo',
      body: 'Giovedì visita agli Uffizi, rientro alle 13.',
      audience: { scope: 'class', classGroupId: s.classId, include: ['guardians', 'teachers'] },
    });
    expect(response.json()).toMatchObject({ recipientCount: 2 });
    classNotice = response.json().id;
    expect(
      error(
        await s.teacher.client.post('/communications', {
          title: 'A tutti',
          body: 'Testo',
          audience: { scope: 'school', roles: ['teacher'] },
        }),
      ),
    ).toEqual([403, 'admin_required']);
    expect(
      error(
        await s.otherTeacher.client.post('/communications', {
          title: 'Non è la mia classe',
          body: 'Testo',
          audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
        }),
      ),
    ).toEqual([403, 'class_teacher_required']);
  });

  it('records the presa visione once, with its time', async () => {
    const mine = (await s.parent.client.get('/me/communications')).json();
    expect(mine.map((c: { title: string; readAt: null }) => [c.title, c.readAt])).toEqual([
      ['Uscita al museo', null],
      ['Sciopero del 30 ottobre', null],
    ]);
    const first = await s.parent.client.post(`/communications/${classNotice}/read`);
    expect(first.statusCode).toBe(201);
    const again = await s.parent.client.post(`/communications/${classNotice}/read`);
    expect(again.json().readAt).toBe(first.json().readAt);
    expect((await s.parent.client.get(`/communications/${classNotice}`)).json()).toMatchObject({
      authorName: 'Prof. Rossi',
      readAt: first.json().readAt,
    });
  });

  it('shows the author who has not read yet', async () => {
    const receipts = (await s.teacher.client.get(`/communications/${classNotice}/receipts`)).json();
    expect(receipts).toMatchObject({ total: 2, read: 1, unread: 1 });
    expect(receipts.recipients.map((r: { displayName: string }) => r.displayName)).toEqual([
      'Prof. Rossi',
      'Mamma Verdi',
    ]);
    expect(error(await s.parent.client.get(`/communications/${classNotice}/receipts`))).toEqual([
      403,
      'not_your_communication',
    ]);
    expect((await s.secretary.get(`/communications/${circular}/receipts`)).json()).toMatchObject({
      total: 1,
      read: 0,
    });
  });

  it('hides a communication from who did not receive it', async () => {
    expect(error(await s.otherTeacher.client.get(`/communications/${circular}`))).toEqual([
      404,
      'communication_not_found',
    ]);
    expect(error(await s.otherTeacher.client.post(`/communications/${circular}/read`))).toEqual([
      404,
      'communication_not_found',
    ]);
  });

  it('writes only to members of the school, and never from a family', async () => {
    expect(
      error(
        await s.teacher.client.post('/communications', {
          title: 'Colloquio',
          body: 'Testo',
          audience: { scope: 'people', userIds: [newId('user')] },
        }),
      ),
    ).toEqual([400, 'unknown_recipient']);
    expect(
      error(
        await s.parent.client.post('/communications', {
          title: 'Dalla famiglia',
          body: 'Testo',
          audience: { scope: 'people', userIds: [s.teacher.userId] },
        }),
      ),
    ).toEqual([403, 'staff_required']);
    await created(
      s.teacher.client.post('/communications', {
        title: 'Per la collega',
        body: 'Testo',
        audience: { scope: 'people', userIds: [s.otherTeacher.userId] },
      }),
    );
  });

  it('withdraws a communication without deleting it', async () => {
    await created(
      s.teacher.client.post(`/communications/${classNotice}/cancel`, { reason: 'data sbagliata' }),
    );
    const notice = (await s.parent.client.get('/me/communications'))
      .json()
      .find((c: { id: string }) => c.id === classNotice);
    expect(notice.cancellation).toMatchObject({ reason: 'data sbagliata' });
  });

  it('lists what I published, also when I do not receive it', async () => {
    const toFamilies = await s.teacher.client.post('/communications', {
      title: 'Solo per le famiglie',
      body: 'Portare il pranzo al sacco.',
      audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
    });
    const sent = (await s.teacher.client.get('/me/communications/sent')).json();
    expect(sent.map((c: { id: string }) => c.id)).toEqual(
      expect.arrayContaining([classNotice, toFamilies.json().id]),
    );
    expect((await s.otherTeacher.client.get('/me/communications/sent')).json()).toEqual([]);
    expect((await s.parent.client.get('/me/communications/sent')).json()).toEqual([]);
  });
});
