import { auditLog } from '@registro/db';
import { newId } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The measures of the plan in force, compact, for the teacher about to give a test. */
describe.skipIf(!HAS_TEST_DATABASE)('compensatory and dispensatory measures, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const pdp = (measures: unknown[]) => ({
    kind: 'pdp',
    schoolYearId: s.yearId,
    sections: { strumenti_compensativi: { text: 'Vedi elenco' } },
    measures,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records structured measures with each version, checking them', async () => {
    await created(
      s.teacher.client.post(
        `/students/${s.studentId}/plans`,
        pdp([{ kind: 'dispensatory', text: 'Lettura ad alta voce' }]),
      ),
    );
    ids.v2 = await created(
      s.teacher.client.post(
        `/students/${s.studentId}/plans`,
        pdp([
          { kind: 'compensatory', text: 'Mappe concettuali' },
          { kind: 'compensatory', text: 'Calcolatrice', subjectId: s.otherSubjectId },
          {
            kind: 'dispensatory',
            text: 'Tempi più lunghi nelle verifiche scritte',
            subjectId: s.subjectId,
          },
        ]),
      ),
    );
    expect(
      error(
        await s.teacher.client.post(
          `/students/${s.studentId}/plans`,
          pdp([{ kind: 'compensatory', text: 'Sintesi vocale', subjectId: newId('subject') }]),
        ),
      ),
    ).toEqual([400, 'unknown_subject']);
    expect(
      error(
        await s.teacher.client.post(
          `/students/${s.studentId}/plans`,
          pdp([
            { kind: 'compensatory', text: 'Mappe' },
            { kind: 'compensatory', text: 'mappe' },
          ]),
        ),
      ),
    ).toEqual([400, 'duplicate_measure']);
    const plan = (await s.teacher.client.get(`/student-plans/${ids.v2}`)).json();
    expect(plan.measures).toHaveLength(3);
  });

  it('shows the class teacher the measures in force, for a subject too', async () => {
    const all = (await s.teacher.client.get(`/students/${s.studentId}/plan-measures`)).json();
    // No version approved yet: the latest one is in force, marked as not approved.
    expect(all.plans).toEqual([
      {
        id: ids.v2,
        kind: 'pdp',
        version: 2,
        schoolYearId: s.yearId,
        approved: false,
        signed: null,
      },
    ]);
    expect(all.measures).toHaveLength(3);
    const art = (
      await s.teacher.client.get(`/students/${s.studentId}/plan-measures?subjectId=${s.subjectId}`)
    ).json();
    expect(art.measures.map((m: { kind: string; text: string }) => [m.kind, m.text])).toEqual([
      ['compensatory', 'Mappe concettuali'],
      ['dispensatory', 'Tempi più lunghi nelle verifiche scritte'],
    ]);
  });

  it('keeps it to the class teachers and the administration, auditing every read', async () => {
    expect(error(await s.parent.client.get(`/students/${s.studentId}/plan-measures`))).toEqual([
      403,
      'plan_access_denied',
    ]);
    expect(
      error(await s.otherTeacher.client.get(`/students/${s.studentId}/plan-measures`)),
    ).toEqual([403, 'not_your_student']);
    const reads = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'student_plan.measures_read'), eq(auditLog.targetId, s.studentId)),
      );
    expect(reads).toHaveLength(2);
    expect(JSON.stringify(reads.map((r) => r.details))).not.toContain('Mappe');
  });
});
