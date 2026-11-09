import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

type Member = Awaited<ReturnType<typeof addMember>>;

/** PLAN-8: student-athletes, their PFP, the sporting motive of a justification. */
describe.skipIf(!HAS_TEST_DATABASE)('student-athletes and the PFP, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Member;
  const ids: Record<string, string> = {};
  const DAY = '2026-10-12';
  const athlete = () => ({
    schoolYearId: s.yearId,
    discipline: 'Nuoto',
    level:
      'Atleta di interesse nazionale riconosciuto dalla federazione o dalla disciplina associata',
    federation: 'FIN',
    schoolTutorId: s.teacher.userId,
    sportTutorName: 'Marco Allenatore',
    sportClub: 'Società Nuoto Esempio',
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the school choose its sporting levels, starting from the register’s list', async () => {
    const view = (await s.teacher.client.get('/school/student-athlete-settings')).json();
    expect(view.sportMotiveRequiresAthlete).toBe(true);
    expect(view.derogationMotives).toEqual(['sport_competition']);
    expect(view.sportLevels).toEqual(view.defaults.sportLevels);
    const settings = {
      sportLevels: [...view.defaults.sportLevels, 'Atleta di livello regionale'],
      sportMotiveRequiresAthlete: true,
      derogationMotives: ['sport_competition'],
    };
    expect(
      error(await s.teacher.client.post('/school/student-athlete-settings', settings)),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await principal.client.post('/school/student-athlete-settings', {
          ...settings,
          sportLevels: ['Serie A', 'serie a'],
        }),
      ),
    ).toEqual([400, 'duplicate_sport_level']);
    await created(principal.client.post('/school/student-athlete-settings', settings));
    const after = (await s.teacher.client.get('/school/student-athlete-settings')).json();
    expect(after.sportLevels).toContain('Atleta di livello regionale');
  });

  it('refuses the sporting motive before the student is recognised', async () => {
    ids.absence = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: DAY,
        kind: 'absence',
      }),
    );
    expect(
      error(
        await s.parent.client.post('/justifications', {
          attendanceEventId: ids.absence,
          reason: 'Gara regionale',
          motive: 'sport_competition',
        }),
      ),
    ).toEqual([422, 'not_student_athlete']);
    const offered = await s.parent.client.get(
      `/students/${s.studentId}/justification-motives?date=${DAY}`,
    );
    expect(offered.json()).toEqual({ motives: [] });
  });

  it('recognises a student-athlete with the school tutor and the sport tutor', async () => {
    const path = `/students/${s.studentId}/student-athletes`;
    expect(error(await s.teacher.client.post(path, athlete()))).toEqual([403, 'role_required']);
    expect(
      error(await principal.client.post(path, { ...athlete(), level: 'Campione di quartiere' })),
    ).toEqual([400, 'unknown_sport_level']);
    expect(
      error(
        await principal.client.post(path, { ...athlete(), schoolTutorId: s.otherTeacher.userId }),
      ),
    ).toEqual([400, 'tutor_not_class_teacher']);
    ids.athlete = await created(principal.client.post(path, athlete()));
    const offered = await s.parent.client.get(
      `/students/${s.studentId}/justification-motives?date=${DAY}`,
    );
    expect(offered.json()).toEqual({ motives: ['sport_competition', 'sport_training'] });
    expect(error(await principal.client.post(path, athlete()))).toEqual([422, 'athlete_exists']);
    const seenByFamily = (await s.parent.client.get(path)).json();
    expect(seenByFamily).toHaveLength(1);
    expect(seenByFamily[0]).toMatchObject({
      discipline: 'Nuoto',
      schoolTutorName: 'Prof. Rossi',
      sportTutorName: 'Marco Allenatore',
      sportClub: 'Società Nuoto Esempio',
    });
    const audit = await h.owner.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'student_athlete.record'));
    expect(JSON.stringify(audit.map((a) => a.details))).not.toContain('Marco Allenatore');
  });

  it('lists the student-athletes for their tutor and for the office', async () => {
    const mine = (
      await s.teacher.client.get(`/me/student-athletes?schoolYearId=${s.yearId}`)
    ).json();
    expect(mine.map((r: { studentId: string }) => r.studentId)).toEqual([s.studentId]);
    expect(mine[0]).toMatchObject({ className: '4ª B', pfpStatus: 'none' });
    expect(
      (await s.otherTeacher.client.get(`/me/student-athletes?schoolYearId=${s.yearId}`)).json(),
    ).toEqual([]);
    expect(error(await s.teacher.client.get(`/student-athletes?schoolYearId=${s.yearId}`))).toEqual(
      [403, 'role_required'],
    );
    const all = (await s.secretary.get(`/student-athletes?schoolYearId=${s.yearId}`)).json();
    expect(all).toHaveLength(1);
  });

  it('lets the class council write and approve the PFP, and the family sign it', async () => {
    const pfp = {
      kind: 'pfp',
      schoolYearId: s.yearId,
      sections: {
        frequenza_assenze: { text: 'Assenze per gare giustificate con il motivo sportivo' },
        verifiche_programmate: { text: 'Verifiche concordate con il tutor scolastico' },
        didattica_distanza: { text: 'Materiali sulla piattaforma della scuola' },
      },
    };
    ids.pfp = await created(s.teacher.client.post(`/students/${s.studentId}/plans`, pfp));
    const templates = (await s.teacher.client.get('/student-plan-templates')).json();
    expect(templates.pfp.map((x: { key: string }) => x.key)).toContain('didattica_distanza');
    const status = (
      await s.teacher.client.get(`/me/student-athletes?schoolYearId=${s.yearId}`)
    ).json();
    expect(status[0].pfpStatus).toBe('draft');
    await created(
      principal.client.post(`/student-plans/${ids.pfp}/approve`, {
        stage: 'initial',
        decidedOn: '2026-10-20',
      }),
    );
    await created(s.parent.client.post(`/student-plans/${ids.pfp}/sign`, { kind: 'signed' }));
    const signed = (await s.secretary.get(`/student-athletes?schoolYearId=${s.yearId}`)).json();
    expect(signed[0].pfpStatus).toBe('signed');
    const read = (await s.parent.client.get(`/student-plans/${ids.pfp}`)).json();
    expect(read).toMatchObject({ kind: 'pfp', access: 'read' });
  });

  it('justifies an absence for a competition, proposing the derogation to the teacher', async () => {
    ids.justification = await created(
      s.parent.client.post('/justifications', {
        attendanceEventId: ids.absence,
        reason: 'Gara regionale',
        motive: 'sport_competition',
      }),
    );
    const today = (await s.teacher.client.get(`/me/today?date=${DAY}`)).json();
    const pending = today.pendingJustifications.find(
      (p: { justificationId: string }) => p.justificationId === ids.justification,
    );
    expect(pending).toMatchObject({ motive: 'sport_competition', suggestsDerogation: true });
  });

  it('refuses a PFP to a student no longer recognised', async () => {
    await created(
      principal.client.post(`/student-athletes/${ids.athlete}/cancel`, { reason: 'Errore' }),
    );
    expect(
      error(
        await s.teacher.client.post(`/students/${s.studentId}/plans`, {
          kind: 'pfp',
          schoolYearId: s.yearId,
          sections: {},
        }),
      ),
    ).toEqual([422, 'pfp_not_athlete']);
  });

  it('offers and accepts the sporting motive to anyone when the school opens it', async () => {
    const motivesPath = `/students/${s.studentId}/justification-motives?date=${DAY}`;
    expect((await s.parent.client.get(motivesPath)).json()).toEqual({ motives: [] });
    const view = (await s.teacher.client.get('/school/student-athlete-settings')).json();
    await created(
      principal.client.post('/school/student-athlete-settings', {
        sportLevels: view.sportLevels,
        sportMotiveRequiresAthlete: false,
        derogationMotives: view.derogationMotives,
      }),
    );
    expect((await s.parent.client.get(motivesPath)).json()).toEqual({
      motives: ['sport_competition', 'sport_training'],
    });
    const late = await created(
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: '2026-10-13',
        kind: 'absence',
      }),
    );
    await created(
      s.parent.client.post('/justifications', {
        attendanceEventId: late,
        reason: 'Allenamento',
        motive: 'sport_training',
      }),
    );
  });
});
