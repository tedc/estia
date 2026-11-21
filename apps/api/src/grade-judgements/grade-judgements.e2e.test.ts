import { auditLog } from '@registro/db';
import { and, eq, like } from 'drizzle-orm';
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

/** Judgements instead of marks in everyday tests (ORD-8): a primaria beside the superiori. */
describe.skipIf(!HAS_TEST_DATABASE)('judgements of everyday tests, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  let primaryClassId: string;
  let pupilId: string;
  let hiddenId: string;
  let visibleId: string;

  const judge = (body: Record<string, unknown>, who: Client = s.teacher.client) =>
    who.post('/judgements', {
      studentId: pupilId,
      subjectId: s.subjectId,
      date: '2026-10-10',
      kind: 'oral',
      ...body,
    });
  const familyView = async () =>
    (await s.parent.client.get(`/students/${pupilId}/judgements`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    primaryClassId = await created(
      s.secretary.post('/classes', {
        schoolYearId: s.yearId,
        schoolLevel: 'primaria',
        level: 3,
        section: 'C',
      }),
    );
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.teacher.userId,
        classGroupId: primaryClassId,
        subjectId: s.subjectId,
      }),
    );
    pupilId = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Verdi',
        birthDate: '2018-05-02',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: pupilId,
        classGroupId: primaryClassId,
        startsOn: '2026-09-15',
      }),
    );
    await created(
      s.secretary.post('/guardianships', {
        studentId: pupilId,
        userId: s.parent.userId,
        relationship: 'mother',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives the primaria the six judgements, each with its key', async () => {
    const response = await s.teacher.client.get(
      `/classes/${primaryClassId}/judgements?subjectId=${s.subjectId}`,
    );
    expect(response.statusCode).toBe(200);
    const view = response.json();
    expect(view.dailyEvaluation).toBe('judgements');
    expect(view.familyDailyJudgements).toBe('chosen');
    expect(view.scale).toEqual([
      { judgement: 'Ottimo', key: '1' },
      { judgement: 'Distinto', key: '2' },
      { judgement: 'Buono', key: '3' },
      { judgement: 'Discreto', key: '4' },
      { judgement: 'Sufficiente', key: '5' },
      { judgement: 'Non sufficiente', key: '6' },
    ]);
    const rules = (await s.teacher.client.get(`/classes/${s.classId}/rules`)).json();
    expect(rules.rules).toMatchObject({ dailyEvaluation: 'tenths', dailyJudgementScale: [] });
  });

  it('records a judgement from its key or its name, and refuses marks there', async () => {
    hiddenId = await created(judge({ judgement: '3', date: '2026-10-01', visibleToFamily: false }));
    expect(hiddenId).toMatch(/^gjd_/);
    visibleId = await created(judge({ judgement: 'distinto' }));
    expect(error(await judge({ judgement: '8' }))).toEqual([422, 'judgement_not_in_scale']);
    expect(
      error(
        await s.teacher.client.post('/grades', {
          studentId: pupilId,
          subjectId: s.subjectId,
          date: '2026-10-10',
          kind: 'oral',
          written: '8',
        }),
      ),
    ).toEqual([422, 'grades_not_for_this_class']);
    // In the 4ª B of the superiori tests have marks.
    expect(error(await judge({ judgement: 'Ottimo', studentId: s.studentId }))).toEqual([
      422,
      'judgements_not_for_this_class',
    ]);
    // A teacher with no post in the class gives nothing.
    expect(error(await judge({ judgement: 'Ottimo' }, s.otherTeacher.client))[0]).toBe(403);
  });

  it('shows the trend of the judgements and never a mean', async () => {
    const view = (
      await s.teacher.client.get(`/classes/${primaryClassId}/judgements?subjectId=${s.subjectId}`)
    ).json();
    expect(view.judgements.map((j: { judgement: string }) => j.judgement)).toEqual([
      'Buono',
      'Distinto',
    ]);
    expect(view.judgements[1]).toMatchObject({ rank: 2, scaleSize: 6, kind: 'oral' });
    expect(view.students).toEqual([
      {
        studentId: pupilId,
        trend: {
          count: 2,
          latest: 'Distinto',
          direction: 'better',
          counts: [0, 1, 1, 0, 0, 0],
          average: null,
        },
      },
    ]);
    const averages = (
      await s.teacher.client.get(`/classes/${primaryClassId}/averages?subjectId=${s.subjectId}`)
    ).json();
    expect(averages.students[0]).toMatchObject({ studentId: pupilId, average: null });
    expect(averages.classAverage ?? null).toBeNull();
  });

  it('lets the school choose what the family sees between periods', async () => {
    const chosen = await familyView();
    expect(chosen.subjects[0].judgements.map((j: { id: string }) => j.id)).toEqual([visibleId]);
    expect(chosen.subjects[0].trend.average).toBeNull();
    // The staff see everything.
    const staff = (await s.teacher.client.get(`/students/${pupilId}/judgements`)).json();
    expect(staff.subjects[0].judgements).toHaveLength(2);

    await created(
      principal.client.post('/school/level-rules/primaria', { familyDailyJudgements: 'all' }),
    );
    expect((await familyView()).subjects[0].judgements).toHaveLength(2);
    await created(
      principal.client.post('/school/level-rules/primaria', { familyDailyJudgements: 'none' }),
    );
    expect((await familyView()).subjects).toEqual([]);
    await created(
      principal.client.post('/school/level-rules/primaria', { familyDailyJudgements: 'all' }),
    );
    // Only the presidenza chooses.
    expect(
      error(
        await s.teacher.client.post('/school/level-rules/primaria', {
          familyDailyJudgements: 'none',
        }),
      )[0],
    ).toBe(403);
    // A stranger's family sees nothing of the child.
    const stranger = await addMember(s, 'guardian', 'Papà Bianchi');
    expect(error(await stranger.client.get(`/students/${pupilId}/judgements`))[0]).toBe(403);
  });

  it('cancels a judgement with a reason, like a grade, and audits it', async () => {
    expect(
      error(
        await s.otherTeacher.client.post(`/judgements/${visibleId}/cancel`, { reason: 'Errore' }),
      ),
    ).toEqual([403, 'not_your_judgement']);
    expect(
      await created(
        s.teacher.client.post(`/judgements/${visibleId}/cancel`, { reason: 'Alunno sbagliato' }),
      ),
    ).toBe(visibleId);
    expect(
      error(await s.teacher.client.post(`/judgements/${visibleId}/cancel`, { reason: 'Ancora' })),
    ).toEqual([422, 'judgement_already_cancelled']);
    const staff = (await s.teacher.client.get(`/students/${pupilId}/judgements`)).json();
    const cancelled = staff.subjects[0].judgements.find((j: { id: string }) => j.id === visibleId);
    expect(cancelled.cancellation).toMatchObject({ reason: 'Alunno sbagliato' });
    expect(staff.subjects[0].trend).toMatchObject({ count: 1, latest: 'Buono', direction: null });
    // The family never sees a cancelled judgement, even with «all».
    const family = await familyView();
    expect(family.subjects[0].judgements.map((j: { id: string }) => j.id)).toEqual([hiddenId]);
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), like(auditLog.action, 'grade_judgement.%')));
    expect(audit.map((a) => a.action).sort()).toEqual([
      'grade_judgement.cancel',
      'grade_judgement.create',
      'grade_judgement.create',
    ]);
  });

  it('keeps another school out', async () => {
    expect(
      error(
        await other.teacher.client.post(`/judgements/${hiddenId}/cancel`, { reason: 'Non è mio' }),
      ),
    ).toEqual([404, 'judgement_not_found']);
    const response = await other.teacher.client.get(`/classes/${primaryClassId}/judgements`);
    expect([403, 404]).toContain(response.statusCode);
  });

  it('lets a school choose judgements for the everyday tests of another level', async () => {
    expect(
      error(
        await principal.client.post('/school/level-rules/secondaria_secondo_grado', {
          dailyJudgementScale: ['Avanzato', 'Base'],
        }),
      ),
    ).toEqual([422, 'not_for_this_level']);
    await created(
      principal.client.post('/school/level-rules/secondaria_secondo_grado', {
        dailyEvaluation: 'judgements',
        dailyJudgementScale: ['Avanzato', 'Intermedio', 'Base'],
      }),
    );
    const id = await created(judge({ judgement: '1', studentId: s.studentId }));
    const view = (await s.teacher.client.get(`/classes/${s.classId}/judgements`)).json();
    expect(view.judgements.find((j: { id: string }) => j.id === id)).toMatchObject({
      judgement: 'Avanzato',
      rank: 1,
      scaleSize: 3,
    });
    expect(
      error(
        await s.teacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date: '2026-10-10',
          kind: 'oral',
          written: '7',
        }),
      ),
    ).toEqual([422, 'grades_not_for_this_class']);
    // Back to marks: grades again.
    await created(principal.client.post('/school/level-rules/secondaria_secondo_grado', {}));
    expect(
      (
        await s.teacher.client.post('/grades', {
          studentId: s.studentId,
          subjectId: s.subjectId,
          date: '2026-10-10',
          kind: 'oral',
          written: '7',
        })
      ).statusCode,
    ).toBe(201);
    const averageInOverview = async () =>
      (
        (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json() as {
          averages: { subjectId: string; average: number | null }[];
        }
      ).averages.find((a) => a.subjectId === s.subjectId)?.average;
    expect(await averageInOverview()).toBe(7);
    // Once the level moves to judgements, the student's page shows no mean, not even of the
    // marks given before (ORD-8, point 3).
    await created(
      principal.client.post('/school/level-rules/secondaria_secondo_grado', {
        dailyEvaluation: 'judgements',
      }),
    );
    expect(await averageInOverview()).toBeNull();
    await created(principal.client.post('/school/level-rules/secondaria_secondo_grado', {}));
  });
});
