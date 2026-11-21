import { auditLog } from '@registro/db';
import { and, eq, inArray } from 'drizzle-orm';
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

/**
 * SEC-10: the needs of the plans (L.104 or DSA basis), the disciplinary measures, the exemptions
 * and the files of plans and measures are special-category data. Every read and every refusal
 * leaves a row in audit_log, with the student and without the content.
 */
describe.skipIf(!HAS_TEST_DATABASE)('reads of special-category data are traced', () => {
  let h: Harness;
  let s: SchoolFixture;
  let stranger: { userId: string; client: Client };
  let measureId: string;
  let planId: string;

  const rowsOf = (actorId: string, actions: string[]) =>
    h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.schoolId, s.schoolId),
          eq(auditLog.actorId, actorId),
          inArray(auditLog.action, actions),
        ),
      );

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    stranger = await addMember(s, 'guardian', 'Genitore estraneo');
    await created(
      s.secretary.post(`/students/${s.studentId}/plan-needs`, {
        kind: 'pei',
        basis: 'l104_certification',
        recordedOn: '2026-10-01',
      }),
    );
    measureId = await created(
      s.secretary.post('/disciplinary-measures', {
        studentId: s.studentId,
        body: 'class_council',
        kind: 'suspension',
        decidedOn: '2026-10-21',
        startsOn: '2026-10-23',
        endsOn: '2026-10-27',
        days: 3,
        description: 'Comportamento offensivo verso un compagno, reiterato.',
      }),
    );
    await created(
      s.secretary.post('/exemptions', {
        studentId: s.studentId,
        kind: 'physical_education_practice',
        startsOn: '2026-10-01',
        endsOn: '2026-12-22',
      }),
    );
    planId = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Quadro informativo di prova' } },
        measures: [],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('leaves a row without content for every read of the class teacher', async () => {
    const base = `/students/${s.studentId}`;
    for (const path of [
      `${base}/plan-needs`,
      `${base}/disciplinary-measures`,
      `${base}/exemptions`,
      `${base}/discipline-acknowledgements`,
      `${base}/pfi-tutors`,
      `/disciplinary-measures/${measureId}/appeals`,
      `/attachments?ownerKind=student_plan&ownerId=${planId}`,
    ])
      expect((await s.teacher.client.get(path)).statusCode, path).toBe(200);
    const rows = await rowsOf(s.teacher.userId, [
      'plan_need.read',
      'disciplinary_measure.read',
      'exemption.read',
      'discipline_acknowledgement.read',
      'pfi_tutor.list',
      'disciplinary_appeal.read',
      'attachment.list',
    ]);
    expect(rows.map((r) => r.action).sort()).toEqual([
      'attachment.list',
      'disciplinary_appeal.read',
      'disciplinary_measure.read',
      'discipline_acknowledgement.read',
      'exemption.read',
      'pfi_tutor.list',
      'plan_need.read',
    ]);
    for (const row of rows) {
      expect((row.details as { studentId: string }).studentId).toBe(s.studentId);
      // Ids and counts only: never the basis, the description or the kind of exemption.
      const text = JSON.stringify(row.details);
      expect(text).not.toMatch(/l104|Comportamento|physical_education|Quadro/);
    }
  });

  it('leaves a row for every refused read', async () => {
    const base = `/students/${s.studentId}`;
    for (const path of [
      `${base}/plan-needs`,
      `${base}/disciplinary-measures`,
      `${base}/exemptions`,
      `/attachments?ownerKind=student_plan&ownerId=${planId}`,
      `${base}/plan-measures`,
    ])
      expect(error(await stranger.client.get(path))[0], path).toBe(403);
    const rows = await rowsOf(stranger.userId, [
      'plan_need.read_refused',
      'disciplinary_measure.read_refused',
      'exemption.read_refused',
      'attachment.list_refused',
      'student_plan.measures_read_refused',
    ]);
    expect(rows.map((r) => [r.action, (r.details as { refused: string }).refused]).sort()).toEqual(
      [
        ['attachment.list_refused', 'not_your_student'],
        ['disciplinary_measure.read_refused', 'not_your_student'],
        ['exemption.read_refused', 'not_your_student'],
        ['plan_need.read_refused', 'not_your_student'],
        ['student_plan.measures_read_refused', 'not_your_student'],
      ].sort(),
    );
  });
});
