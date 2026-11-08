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

const RISK = { absenceShare: 0.15, gradeDrop: 1, disciplinaryNotes: 3, insufficientSubjects: 3 };

/**
 * STAT-1: who reads the dropout-risk signals is the school's choice after its impact assessment
 * (GDPR art. 35): the teachers of the class and the administration by default, then only the
 * coordinator and the presidenza, only the presidenza, or nobody (nothing computed).
 */
describe.skipIf(!HAS_TEST_DATABASE)('audience of the dropout signals, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let coordinator: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    // 400 minutes a year: 70 missed is over 15% of the monte ore, a signal.
    s = await setUpSchool(h, { annualMinutes: 400 });
    principal = await addMember(s, 'principal', 'Dirigente');
    coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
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
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-20',
        kind: 'late_entry',
        minutes: 70,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  const risk = async (client: Client) =>
    (await client.get(`/classes/${s.classId}/statistics/risk`)).json() as {
      shown: boolean;
      students: { studentId: string }[];
    };
  const flagged = async (client: Client) => {
    const r = await risk(client);
    return r.shown ? r.students.map((x) => x.studentId) : null;
  };
  const audience = (dropoutAudience: string) =>
    principal.client.post('/school/risk-settings', { ...RISK, dropoutAudience });
  const schoolHigh = async () =>
    (await principal.client.get(`/statistics/school?schoolYearId=${s.yearId}`)).json() as {
      dropoutShown: boolean;
      classes: { classGroupId: string; dropoutHigh: number }[];
    };

  it('shows the signals to the class teachers and the administration by default', async () => {
    expect((await s.teacher.client.get('/school/risk-settings')).json()).toMatchObject({
      dropoutAudience: 'class_teachers',
    });
    expect(await flagged(s.teacher.client)).toEqual([s.studentId]);
    expect(await flagged(coordinator.client)).toEqual([s.studentId]);
    expect(await flagged(s.secretary)).toEqual([s.studentId]);
    expect((await schoolHigh()).dropoutShown).toBe(true);
  });

  it('is changed by the presidenza only, among the known audiences', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/risk-settings', {
          ...RISK,
          dropoutAudience: 'presidenza',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(error(await audience('everybody'))).toEqual([400, 'validation_failed']);
  });

  it('narrows to the coordinator and the presidenza', async () => {
    await created(audience('coordinator'));
    expect(await flagged(s.teacher.client)).toBeNull();
    expect(await flagged(s.secretary)).toBeNull();
    expect(await flagged(coordinator.client)).toEqual([s.studentId]);
    expect(await flagged(principal.client)).toEqual([s.studentId]);
    // Who does not teach in the class is still refused as before.
    expect(error(await s.otherTeacher.client.get(`/classes/${s.classId}/statistics/risk`))).toEqual(
      [403, 'not_your_class'],
    );
  });

  it('narrows to the presidenza', async () => {
    await created(audience('presidenza'));
    expect(await flagged(coordinator.client)).toBeNull();
    expect(await flagged(principal.client)).toEqual([s.studentId]);
  });

  it('computes nothing when the school turns the signals off', async () => {
    await created(audience('off'));
    expect(await risk(principal.client)).toEqual({
      classGroupId: s.classId,
      shown: false,
      students: [],
    });
    const school = await schoolHigh();
    expect(school.dropoutShown).toBe(false);
    expect(school.classes.every((c) => c.dropoutHigh === 0)).toBe(true);
  });

  it('keeps the audience when an older client does not send it', async () => {
    await created(principal.client.post('/school/risk-settings', RISK));
    expect((await s.teacher.client.get('/school/risk-settings')).json()).toMatchObject({
      dropoutAudience: 'off',
    });
  });

  it('records every change in the audit log', async () => {
    const rows = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'school.risk_settings'), eq(auditLog.targetId, s.schoolId)));
    expect(rows.map((r) => r.details)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ dropoutAudience: 'coordinator' }),
        expect.objectContaining({ dropoutAudience: 'off' }),
      ]),
    );
  });
});
