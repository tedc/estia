import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, type SchoolFixture, setUpSchool } from '../../test/school';

/** Acts queue notifications for the family, as each person prefers; the worker comes later. */
describe.skipIf(!HAS_TEST_DATABASE)('notifications, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with push at once and email in the daily digest, and keeps my choices', async () => {
    const matrix = (await s.parent.client.get('/me/notification-preferences')).json();
    expect(matrix).toContainEqual({ kind: 'grade', channel: 'push', mode: 'immediate' });
    expect(matrix).toContainEqual({ kind: 'grade', channel: 'email', mode: 'digest' });
    await created(
      s.parent.client.post('/me/notification-preferences', {
        kind: 'grade',
        channel: 'email',
        mode: 'off',
      }),
    );
    await created(
      s.parent.client.post('/me/notification-preferences', {
        kind: 'grade',
        channel: 'email',
        mode: 'off',
      }),
    );
    expect((await s.parent.client.get('/me/notification-preferences')).json()).toContainEqual({
      kind: 'grade',
      channel: 'email',
      mode: 'off',
    });
  });

  it('queues a notification for the family when a grade or an absence is recorded', async () => {
    const grade = await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-21',
        kind: 'oral',
        written: '7',
      }),
    );
    const absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-21',
        kind: 'absence',
      }),
    );
    const mine = (await s.parent.client.get('/me/notifications')).json();
    const about = (id: string) =>
      mine
        .filter((n: { targetId: string }) => n.targetId === id)
        .map((n: { channel: string; mode: string }) => `${n.channel}:${n.mode}`)
        .sort();
    expect(about(grade)).toEqual(['push:immediate']);
    expect(about(absence)).toEqual(['email:digest', 'push:immediate']);
    expect(mine.every((n: { status: string }) => n.status === 'pending')).toBe(true);
    // The author is never notified of their own act, and other people see none of this.
    // (The teachers' own invitation to choose the password, from when the office added them, is
    // about their account, not about this act.)
    const news = async (client: typeof s.teacher.client) =>
      ((await client.get('/me/notifications')).json() as { kind: string }[]).filter(
        (n) => n.kind !== 'invitation',
      );
    expect(await news(s.teacher.client)).toEqual([]);
    expect(await news(s.otherTeacher.client)).toEqual([]);
  });

  // TEST-1: an excluded guardian gets no new notification about the student.
  it('queues nothing for a guardian excluded by a court', async () => {
    const excluded = await addMember(s, 'guardian', 'Papà Escluso');
    const guardianship = await created(
      s.secretary.post('/guardianships', {
        studentId: s.studentId,
        userId: excluded.userId,
        relationship: 'father',
      }),
    );
    await created(
      s.secretary.post(`/guardianships/${guardianship}/deny-access`, {
        reason: 'Provvedimento del tribunale',
      }),
    );
    const grade = await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-22',
        kind: 'oral',
        written: '8',
      }),
    );
    expect((await excluded.client.get('/me/notifications')).json()).toEqual([]);
    // The other parent does get it.
    const mine = (await s.parent.client.get('/me/notifications')).json();
    expect(mine.some((n: { targetId: string }) => n.targetId === grade)).toBe(true);
  });
});
