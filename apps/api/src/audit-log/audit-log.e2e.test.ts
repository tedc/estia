import { accessLog, auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  HAS_TEST_DATABASE,
  type Harness,
  passwordSession,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

const PASSWORD = 'una-password-lunga-abbastanza';

interface Entry {
  id: string;
  action: string;
  actorId: string | null;
  actorName: string | null;
  studentId: string | null;
  details: Record<string, unknown>;
}

/**
 * SEC-11: the presidenza consults the register of actions and the sign-in events; the
 * consultation is itself recorded; teachers and the office are refused (and recorded).
 */
describe.skipIf(!HAS_TEST_DATABASE)('consulting audit_log and the access log', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; email: string; client: Client };
  let planId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Bianchi');
    planId = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Quadro informativo di prova' } },
        measures: [],
      }),
    );
    // Two reads of the PEI by the class teacher, one of the health notes.
    await s.teacher.client.get(`/student-plans/${planId}`);
    await s.teacher.client.get(`/student-plans/${planId}`);
    await s.teacher.client.get(`/students/${s.studentId}/health-notes`);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('answers «who read the data of this student», by action and author', async () => {
    const response = await principal.client.get(
      `/audit-log?studentId=${s.studentId}&action=student_plan.read&actorId=${s.teacher.userId}`,
    );
    expect(response.statusCode).toBe(200);
    const items: Entry[] = response.json().items;
    expect(items).toHaveLength(2);
    for (const item of items)
      expect(item).toMatchObject({
        action: 'student_plan.read',
        actorId: s.teacher.userId,
        studentId: s.studentId,
      });
    expect(items[0]?.actorName).toBeTruthy();
    // The student as target (health notes) counts too.
    const all: Entry[] = (
      await principal.client.get(`/audit-log?studentId=${s.studentId}&limit=200`)
    ).json().items;
    expect(all.map((i) => i.action)).toEqual(
      expect.arrayContaining(['student_plan.read', 'health_note.read', 'student_plan.version']),
    );
    // `_` is a letter in the prefix, not a wildcard.
    expect(
      (await principal.client.get('/audit-log?action=student_plan_read')).json().items,
    ).toEqual([]);
  });

  it('pages newest first and filters by days', async () => {
    const first = (
      await principal.client.get(
        `/audit-log?studentId=${s.studentId}&action=student_plan.read&limit=1`,
      )
    ).json();
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = (
      await principal.client.get(
        `/audit-log?studentId=${s.studentId}&action=student_plan.read&limit=1&cursor=${first.nextCursor}`,
      )
    ).json();
    expect(second.items).toHaveLength(1);
    expect(second.items[0].id).not.toBe(first.items[0].id);
    expect(second.nextCursor).toBeNull();
    expect(
      (await principal.client.get('/audit-log?from=2001-01-01&to=2001-12-31')).json().items,
    ).toEqual([]);
    expect(error(await principal.client.get('/audit-log?cursor=nonsense'))).toEqual([
      400,
      'invalid_cursor',
    ]);
  });

  it('records every consultation, and refuses the class teacher and the office', async () => {
    expect(error(await s.teacher.client.get('/audit-log'))).toEqual([403, 'role_required']);
    expect(error(await s.secretary.get('/access-log'))).toEqual([403, 'role_required']);
    const reads = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.actorId, principal.userId)));
    const consulted = reads.filter((r) => r.action === 'audit_log.read');
    expect(consulted.length).toBeGreaterThanOrEqual(4);
    expect(
      consulted.some((r) => (r.details as { studentId?: string }).studentId === s.studentId),
    ).toBe(true);
    const refused = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'audit_log.read_refused')));
    expect(refused.map((r) => r.actorId)).toEqual([s.teacher.userId]);
  });

  it('records accesses, failures and sign-outs, and shows them to the presidenza', async () => {
    const attempt = (email: string, password: string) =>
      h.app.inject({
        method: 'POST',
        url: '/api/auth/sign-in/email',
        headers: { origin: WEB_ORIGIN, 'content-type': 'application/json' },
        payload: { email, password },
      });
    expect((await attempt(principal.email, 'password-sbagliata-di-prova')).statusCode).toBe(401);
    expect((await attempt('nessuno@example.test', 'password-sbagliata-di-prova')).statusCode).toBe(
      401,
    );
    const cookie = await passwordSession(h, principal.email, PASSWORD);
    const out = await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { origin: WEB_ORIGIN, cookie, 'content-type': 'application/json' },
      payload: {},
    });
    expect(out.statusCode).toBe(200);

    const rows = await h.owner.db
      .select()
      .from(accessLog)
      .where(eq(accessLog.userId, principal.userId));
    const events = rows.map((r) => r.event);
    expect(events).toEqual(expect.arrayContaining(['sign_in', 'sign_in_failed', 'sign_out']));
    const failed = rows.find((r) => r.event === 'sign_in_failed');
    expect(failed).toMatchObject({ method: 'password', ipAddress: expect.any(String) });
    expect(failed?.emailHash).toMatch(/^[0-9a-f]{64}$/);
    // Never the email in clear, anywhere in the row.
    expect(JSON.stringify(rows)).not.toContain(principal.email);

    const page = (await principal.client.get(`/access-log?userId=${principal.userId}`)).json();
    expect(page.items.map((i: { event: string }) => i.event)).toEqual(
      expect.arrayContaining(['sign_in', 'sign_in_failed', 'sign_out']),
    );
    expect(page.items[0]).toMatchObject({ userName: 'Dirigente Bianchi', method: 'password' });
    // An attempt on an email of nobody is in no school's view.
    const failures = (await principal.client.get('/access-log?event=sign_in_failed&limit=200'))
      .json()
      .items.map((i: { userId: string | null }) => i.userId);
    expect(failures).not.toContain(null);
    const consulted = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'access_log.read')));
    expect(consulted.length).toBeGreaterThanOrEqual(2);
  });

  it('does not take the client address from a header the client sends', async () => {
    await h.app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: {
        origin: WEB_ORIGIN,
        'content-type': 'application/json',
        'x-registro-client-ip': '203.0.113.66',
      },
      payload: { email: principal.email, password: 'ancora-sbagliata-di-prova' },
    });
    const rows = await h.owner.db
      .select({ ip: accessLog.ipAddress })
      .from(accessLog)
      .where(eq(accessLog.userId, principal.userId));
    expect(rows.map((r) => r.ip)).not.toContain('203.0.113.66');
  });
});
