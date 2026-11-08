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

/** CONF-3: the school decides how whoever has not chosen is notified; the person still wins. */
describe.skipIf(!HAS_TEST_DATABASE)("the school's notification defaults, end to end", () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  const absencesByEmailAtOnce = {
    defaults: [{ kind: 'absence', channel: 'email', mode: 'immediate' }],
  };

  it("starts from the register's suggestion and is read by the staff only", async () => {
    const matrix = (await s.teacher.client.get('/school/notification-defaults')).json();
    expect(matrix).toHaveLength(20);
    expect(matrix).toContainEqual({
      kind: 'absence',
      channel: 'email',
      mode: 'digest',
      registerMode: 'digest',
    });
    expect(matrix).toContainEqual({
      kind: 'substitution',
      channel: 'email',
      mode: 'immediate',
      registerMode: 'immediate',
    });
    expect(matrix.some((p: { kind: string }) => p.kind === 'invitation')).toBe(false);
    expect(error(await s.parent.client.get('/school/notification-defaults'))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('is changed by the presidenza only, every change audited', async () => {
    expect(
      error(await s.teacher.client.post('/school/notification-defaults', absencesByEmailAtOnce)),
    ).toEqual([403, 'role_required']);
    expect(
      error(await s.secretary.post('/school/notification-defaults', absencesByEmailAtOnce)),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await principal.client.post('/school/notification-defaults', {
          defaults: [{ kind: 'invitation', channel: 'email', mode: 'off' }],
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/notification-defaults', absencesByEmailAtOnce));
    // Saved twice: changed in place, one row per kind and channel.
    await created(principal.client.post('/school/notification-defaults', absencesByEmailAtOnce));
    expect((await s.teacher.client.get('/school/notification-defaults')).json()).toContainEqual({
      kind: 'absence',
      channel: 'email',
      mode: 'immediate',
      registerMode: 'digest',
    });
    const audited = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'school.notification_defaults'), eq(auditLog.targetId, s.schoolId)),
      );
    expect(audited).toHaveLength(2);
  });

  it("applies the school's choice to whoever has not chosen, and the person's choice wins", async () => {
    expect((await s.parent.client.get('/me/notification-preferences')).json()).toContainEqual({
      kind: 'absence',
      channel: 'email',
      mode: 'immediate',
    });
    const absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-21',
        kind: 'absence',
      }),
    );
    const about = async (id: string) =>
      ((await s.parent.client.get('/me/notifications')).json() as Record<string, string>[])
        .filter((n) => n.targetId === id)
        .map((n) => `${n.channel}:${n.mode}`)
        .sort();
    expect(await about(absence)).toEqual(['email:immediate', 'push:immediate']);

    await created(
      s.parent.client.post('/me/notification-preferences', {
        kind: 'absence',
        channel: 'email',
        mode: 'off',
      }),
    );
    const late = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-22',
        kind: 'absence',
      }),
    );
    expect(await about(late)).toEqual(['push:immediate']);
  });
});
