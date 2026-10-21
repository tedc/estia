import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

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
    expect((await s.teacher.client.get('/me/notifications')).json()).toEqual([]);
    expect((await s.otherTeacher.client.get('/me/notifications')).json()).toEqual([]);
  });
});
