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
 * CONF-2: the share of the allowed absences from which a student is «vicino al limite» is the
 * school's choice (80% by default); the three quarters of attendance stay those of the law.
 */
describe.skipIf(!HAS_TEST_DATABASE)('attendance warning share of the school, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    // 400 minutes a year: 100 may be missed. 70 missed: under 80%, over 60%.
    s = await setUpSchool(h, { annualMinutes: 400 });
    principal = await addMember(s, 'principal', 'Dirigente');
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

  const status = async (client: Client) =>
    (await client.get(`/students/${s.studentId}/overview`)).json().validity.status;

  it('warns from 80% of the allowed absences by default', async () => {
    expect((await s.teacher.client.get('/school/risk-settings')).json()).toEqual({
      ...RISK,
      attendanceWarningShare: 0.8,
      dropoutAudience: 'class_teachers',
    });
    expect(await status(s.teacher.client)).toBe('ok');
  });

  it('is changed by the presidenza only, between 0 and 1', async () => {
    const body = { ...RISK, attendanceWarningShare: 0.6 };
    expect(error(await s.teacher.client.post('/school/risk-settings', body))).toEqual([
      403,
      'role_required',
    ]);
    for (const attendanceWarningShare of [0, 1.2, 0.555])
      expect(
        error(
          await principal.client.post('/school/risk-settings', { ...RISK, attendanceWarningShare }),
        ),
        String(attendanceWarningShare),
      ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/risk-settings', body));
    expect((await s.teacher.client.get('/school/risk-settings')).json()).toEqual({
      ...body,
      dropoutAudience: 'class_teachers',
    });
  });

  it('flags the student for the teacher, the family and the statistics', async () => {
    expect(await status(s.teacher.client)).toBe('at_risk');
    expect(await status(s.parent.client)).toBe('at_risk');
    const attendance = (
      await s.teacher.client.get(`/classes/${s.classId}/statistics/attendance`)
    ).json();
    expect(attendance.students[0]).toMatchObject({ studentId: s.studentId, status: 'at_risk' });
  });

  it('keeps the share when an older client does not send it', async () => {
    await created(principal.client.post('/school/risk-settings', RISK));
    expect((await s.teacher.client.get('/school/risk-settings')).json()).toMatchObject({
      attendanceWarningShare: 0.6,
    });
    expect(await status(s.teacher.client)).toBe('at_risk');
  });

  it('records every change in the audit log', async () => {
    const rows = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'school.risk_settings'), eq(auditLog.targetId, s.schoolId)));
    expect(rows.map((r) => r.details)).toEqual(
      expect.arrayContaining([expect.objectContaining({ attendanceWarningShare: 0.6 })]),
    );
  });
});
