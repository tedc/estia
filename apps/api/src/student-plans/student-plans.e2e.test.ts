import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** Versioned, access-controlled, traceable: every read leaves a trace. */
describe.skipIf(!HAS_TEST_DATABASE)('PEI and PDP, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const plan = (text: string) => ({
    kind: 'pei',
    schoolYearId: s.yearId,
    sections: { quadro_informativo: { text }, interventi_studente: { text: 'Mappe concettuali' } },
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives the sections of the national models', async () => {
    const templates = (await s.teacher.client.get('/student-plan-templates')).json();
    expect(templates.pei).toHaveLength(13);
    expect(templates.pdp.map((x: { key: string }) => x.key)).toContain('misure_dispensative');
  });

  it('adds versions written by the class council, never overwriting', async () => {
    ids.v1 = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, plan('Prima stesura')),
    );
    ids.v2 = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, plan('Dopo il GLO')),
    );
    const versions = (await s.teacher.client.get(`/students/${s.studentId}/plans`)).json();
    expect(versions.map((v: { id: string; version: number }) => [v.id, v.version])).toEqual([
      [ids.v1, 1],
      [ids.v2, 2],
    ]);
    const first = (await s.teacher.client.get(`/student-plans/${ids.v1}`)).json();
    expect(first).toMatchObject({
      version: 1,
      authorName: 'Prof. Rossi',
      access: 'write',
      sections: { quadro_informativo: { text: 'Prima stesura' } },
    });
  });

  it('refuses sections outside the model', async () => {
    expect(
      error(
        await s.teacher.client.post(`/students/${s.studentId}/plans`, {
          kind: 'pdp',
          schoolYearId: s.yearId,
          sections: { quadro_informativo: { text: 'del PEI' } },
        }),
      ),
    ).toEqual([400, 'unknown_section']);
  });

  it('lets guardians read and not write', async () => {
    const read = (await s.parent.client.get(`/student-plans/${ids.v2}`)).json();
    expect(read).toMatchObject({
      access: 'read',
      sections: { quadro_informativo: { text: 'Dopo il GLO' } },
    });
    expect(
      error(await s.parent.client.post(`/students/${s.studentId}/plans`, plan('dalla famiglia'))),
    ).toEqual([403, 'plan_read_only']);
  });

  it('keeps out teachers outside the class council', async () => {
    expect(error(await s.otherTeacher.client.get(`/students/${s.studentId}/plans`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect(error(await s.otherTeacher.client.get(`/student-plans/${ids.v1}`))).toEqual([
      403,
      'not_your_student',
    ]);
  });

  it('audits every read, without the content', async () => {
    await s.secretary.get(`/student-plans/${ids.v1}`);
    const reads = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'student_plan.read'), eq(auditLog.targetId, ids.v1 as string)),
      );
    // The teacher, then the secretary; refused attempts leave no read.
    expect(reads).toHaveLength(2);
    expect(JSON.stringify(reads.map((r) => r.details))).not.toContain('Prima stesura');
    const lists = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'student_plan.list'), eq(auditLog.targetId, s.studentId)));
    expect(lists).toHaveLength(1);
  });
});
