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

/** The rules of each school level (ORD-3): the law's, the school's, what it changes per level. */
describe.skipIf(!HAS_TEST_DATABASE)('school level rules, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  let primaryClassId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // The school is a comprensivo: a 5ª of the primaria beside the 4ª B of the superiori.
    primaryClassId = await created(
      s.secretary.post('/classes', {
        schoolYearId: s.yearId,
        schoolLevel: 'primaria',
        level: 5,
        section: 'C',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists every level with the law beside it and the levels the school uses', async () => {
    const response = await s.teacher.client.get('/school/level-rules');
    expect(response.statusCode).toBe(200);
    const { levels } = response.json();
    expect(levels).toHaveLength(7);
    const byLevel = Object.fromEntries(
      levels.map((l: { schoolLevel: string }) => [l.schoolLevel, l]),
    );
    expect(byLevel.primaria.inUse).toBe(true);
    expect(byLevel.secondaria_secondo_grado.inUse).toBe(true);
    expect(byLevel.infanzia.inUse).toBe(false);
    expect(byLevel.primaria.rules).toMatchObject({
      evaluation: 'judgements',
      passMark: null,
      finalOutcome: 'next_level',
      attendanceShare: null,
    });
    expect(byLevel.secondaria_secondo_grado.rules).toMatchObject({
      evaluation: 'tenths',
      passMark: 6,
      maxDebtSubjects: 3,
      finalOutcome: 'state_exam',
      attendanceShare: 0.75,
    });
    expect(byLevel.secondaria_secondo_grado.sources.attendanceShare).toEqual({
      norm: 'DPR 122/2009, art. 14, c. 7 (tre quarti del monte ore)',
      toVerify: false,
    });
    expect(byLevel.infanzia.changeable).toEqual(['studentsPerCompanion']);
    expect(byLevel.primaria.overrides).toEqual({});
  });

  it('keeps the school-wide values as the default of each level', async () => {
    await created(principal.client.post('/school/grade-settings', { passMark: 5.5 }));
    const view = (await s.teacher.client.get('/school/level-rules/secondaria_primo_grado')).json();
    expect(view.rules.passMark).toBe(5.5);
    expect(view.law.passMark).toBe(6);
    const primary = (await s.teacher.client.get('/school/level-rules/primaria')).json();
    expect(primary.rules.passMark).toBeNull();
  });

  it('lets the presidenza change what the law leaves to the school, and audits it', async () => {
    const scale = ['Avanzato', 'Intermedio', 'Base', 'In via di prima acquisizione'];
    const id = await created(
      principal.client.post('/school/level-rules/primaria', {
        judgementScale: scale,
        studentsPerCompanion: 10,
      }),
    );
    expect(id).toMatch(/^slr_/);
    const view = (await s.teacher.client.get('/school/level-rules/primaria')).json();
    expect(view.rules.judgementScale).toEqual(scale);
    expect(view.rules.studentsPerCompanion).toBe(10);
    expect(view.overrides).toEqual({ judgementScale: scale, studentsPerCompanion: 10 });
    // Written again: the same row, and what is left out goes back to the default.
    expect(
      await created(
        principal.client.post('/school/level-rules/primaria', { studentsPerCompanion: 12 }),
      ),
    ).toBe(id);
    const again = (await s.teacher.client.get('/school/level-rules/primaria')).json();
    expect(again.rules.judgementScale).toEqual(view.law.judgementScale);
    expect(again.rules.studentsPerCompanion).toBe(12);
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'school.level_rules')));
    expect(audit).toHaveLength(2);
    expect(audit[0]?.targetId).toBe(id);
    expect(
      audit.map((a) => (a.details as { studentsPerCompanion: number }).studentsPerCompanion).sort(),
    ).toEqual([10, 12]);
  });

  it('answers the rules of a class from its level', async () => {
    const primary = (await s.teacher.client.get(`/classes/${primaryClassId}/rules`)).json();
    expect(primary).toMatchObject({
      classGroupId: primaryClassId,
      schoolLevel: 'primaria',
      year: 5,
      isFinalYear: true,
      rules: {
        evaluation: 'judgements',
        studentsPerCompanion: 12,
        competenceCertificationYears: [5],
      },
    });
    const upper = (await s.teacher.client.get(`/classes/${s.classId}/rules`)).json();
    expect(upper).toMatchObject({
      schoolLevel: 'secondaria_secondo_grado',
      year: 4,
      isFinalYear: false,
      rules: { creditYears: [3, 4, 5], suspendedJudgement: true },
    });
  });

  it('refuses what the law fixes, with stable codes', async () => {
    const post = (level: string, body: object) =>
      principal.client.post(`/school/level-rules/${level}`, body);
    expect(error(await post('primaria', { passMark: 6 }))).toEqual([422, 'not_for_this_level']);
    expect(error(await post('secondaria_primo_grado', { maxDebtSubjects: 2 }))).toEqual([
      422,
      'not_for_this_level',
    ]);
    expect(error(await post('primaria', { civicEducationHours: 20 }))).toEqual([
      422,
      'below_legal_minimum',
    ]);
    expect(error(await post('primaria', { behaviourScale: ['Buono', 'buono'] }))).toEqual([
      422,
      'invalid_scale',
    ]);
    expect(error(await post('primaria', { studentsPerCompanion: 0 }))).toEqual([
      400,
      'validation_failed',
    ]);
    expect(error(await post('scuola_inventata', {}))).toEqual([400, 'validation_failed']);
    // A value the law fixes is refused, and what the school changed stays as it was.
    expect(error(await post('primaria', { attendanceShare: 0.5 }))).toEqual([
      400,
      'validation_failed',
    ]);
    const kept = (await principal.client.get('/school/level-rules/primaria')).json();
    expect(kept.overrides).toEqual({ studentsPerCompanion: 12 });
  });

  it('lets only the presidenza change, only the staff read', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/level-rules/primaria', { studentsPerCompanion: 9 }),
      ),
    ).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get('/school/level-rules'))).toEqual([403, 'role_required']);
    expect(error(await s.parent.client.get(`/classes/${s.classId}/rules`))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('shows another school nothing of this one', async () => {
    const view = (await other.teacher.client.get('/school/level-rules/primaria')).json();
    expect(view.overrides).toEqual({});
    expect(view.inUse).toBe(false);
    expect(view.rules.studentsPerCompanion).toBe(15);
    expect(error(await other.teacher.client.get(`/classes/${primaryClassId}/rules`))).toEqual([
      404,
      'class_not_found',
    ]);
  });
});
