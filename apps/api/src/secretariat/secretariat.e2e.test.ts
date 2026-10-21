import { periods, scrutinies, scrutinyStudents } from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** Enrollments with history, the passage to the next year, CSV imports and exports. */
describe.skipIf(!HAS_TEST_DATABASE)('secretariat, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const student = async (givenName: string, classGroupId: string) => {
    const id = await created(
      s.secretary.post('/students', { givenName, familyName: 'Prova', birthDate: '2010-01-01' }),
    );
    await created(
      s.secretary.post('/enrollments', { studentId: id, classGroupId, startsOn: '2026-09-15' }),
    );
    return id;
  };
  const enrollmentOf = async (studentId: string) =>
    (
      (await s.secretary.get(`/students/${studentId}/enrollments`)).json() as {
        id: string;
        endsOn: string | null;
      }[]
    ).find((e) => e.endsOn === null)?.id as string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('changes class mid-year keeping both enrollments, and wants a destination for a transfer', async () => {
    ids.mover = await student('Mario', s.classId);
    await created(
      s.secretary.post(`/enrollments/${await enrollmentOf(ids.mover)}/class-change`, {
        classGroupId: s.otherClassId,
        from: '2026-11-02',
      }),
    );
    const history = (await s.secretary.get(`/students/${ids.mover}/enrollments`)).json();
    expect(history).toMatchObject([
      { className: '4ª B', endsOn: '2026-11-01', endReason: 'class_change', destination: '5ª A' },
      { className: '5ª A', startsOn: '2026-11-02', endsOn: null },
    ]);
    const roll = (
      await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=2026-11-03&slot=1`)
    ).json();
    expect(roll.students.map((x: { studentId: string }) => x.studentId)).not.toContain(ids.mover);
    expect(
      error(
        await s.secretary.post(`/enrollments/${await enrollmentOf(ids.mover)}/end`, {
          endsOn: '2026-12-01',
          reason: 'transferred',
        }),
      ),
    ).toEqual([400, 'destination_required']);
    await created(
      s.secretary.post(`/enrollments/${await enrollmentOf(ids.mover)}/end`, {
        endsOn: '2026-12-01',
        reason: 'transferred',
        destination: 'Liceo Galilei, Firenze',
      }),
    );
  });

  it('passes to the next year from the outcomes, after a preview, refusing pending ones', async () => {
    ids.luca = await student('Luca', s.classId);
    ids.anna = await student('Anna', s.otherClassId);
    ids.marco = await student('Marco', s.classId);
    const periodId = newId('period');
    await h.owner.db.insert(periods).values({
      id: periodId,
      schoolId: s.schoolId,
      schoolYearId: s.yearId,
      kind: 'other',
      ordinal: 1,
      name: 'Anno',
      startsOn: '2026-09-14',
      endsOn: '2027-06-10',
    });
    const final = async (classGroupId: string, outcomes: [string, string][]) => {
      const id = newId('scrutiny');
      await h.owner.db.insert(scrutinies).values({
        id,
        schoolId: s.schoolId,
        periodId,
        classGroupId,
        isFinal: true,
        openedBy: s.teacher.userId,
      });
      await h.owner.db.insert(scrutinyStudents).values(
        outcomes.map(([studentId, outcome]) => ({
          schoolId: s.schoolId,
          scrutinyId: id,
          studentId,
          outcome: outcome as 'admitted',
          // A student not admitted has the motivation of the council (database check).
          outcomeMotivation: outcome === 'not_admitted' ? 'Carenze gravi in più materie' : null,
        })),
      );
      await h.owner.db
        .update(scrutinies)
        .set({ closedAt: new Date(), closedBy: s.teacher.userId })
        .where(eq(scrutinies.id, id));
    };
    await final(s.classId, [
      [s.studentId, 'admitted'],
      [ids.luca as string, 'not_admitted'],
    ]);
    await final(s.otherClassId, [[ids.anna as string, 'admitted']]);
    const request = { label: '2027/28', startsOn: '2027-09-01', endsOn: '2028-08-31' };
    const preview = (
      await s.secretary.post(`/school-years/${s.yearId}/rollover/preview`, request)
    ).json();
    expect(preview.classes).toEqual([
      { level: 4, section: 'B' },
      { level: 5, section: 'B' },
    ]);
    expect(preview.graduating.map((g: { studentName: string }) => g.studentName)).toEqual([
      'Prova Anna',
    ]);
    expect(preview.pending.map((p: { studentName: string }) => p.studentName)).toEqual([
      'Prova Marco',
    ]);
    expect(error(await s.secretary.post(`/school-years/${s.yearId}/rollover`, request))).toEqual([
      422,
      'pending_outcomes',
    ]);
    await created(
      s.secretary.post(`/enrollments/${await enrollmentOf(ids.marco as string)}/end`, {
        endsOn: '2027-03-10',
        reason: 'withdrawn',
      }),
    );
    const result = (await s.secretary.post(`/school-years/${s.yearId}/rollover`, request)).json();
    expect(result).toMatchObject({ classes: 2, enrollments: 2 });
    const giulia = (await s.secretary.get(`/students/${s.studentId}/enrollments`)).json();
    expect(
      giulia.map(
        (e: { className: string; schoolYearLabel: string }) =>
          `${e.className} ${e.schoolYearLabel}`,
      ),
    ).toEqual(['4ª B 2026/27', '5ª B 2027/28']);
    expect(giulia[0]).toMatchObject({ endsOn: '2027-08-31', endReason: 'year_end' });
    // Once only, whatever the label: no second year with every student enrolled twice.
    expect(
      error(
        await s.secretary.post(`/school-years/${s.yearId}/rollover`, {
          ...request,
          label: '2028/29',
        }),
      ),
    ).toEqual([422, 'already_rolled_over']);
    expect(
      error(await s.teacher.client.post(`/school-years/${s.yearId}/rollover`, request)),
    ).toEqual([403, 'role_required']);
  });

  it('imports students with a preview of the wrong rows, all or nothing', async () => {
    const bad =
      'cognome;nome;data_nascita;codice_fiscale;classe\nBianchi;Sara;03/05/2011;;4B\nRossi;;31/02/2011;;9Z\n';
    const preview = (
      await s.secretary.post('/imports/preview', {
        kind: 'students',
        csv: bad,
        schoolYearId: s.yearId,
      })
    ).json();
    expect(preview).toMatchObject({ rows: 2, valid: 1, missingColumns: [] });
    expect(preview.errors).toEqual([
      { line: 3, messages: ['nome mancante', 'data di nascita non valida', 'classe non valida'] },
    ]);
    expect(
      error(
        await s.secretary.post('/imports', { kind: 'students', csv: bad, schoolYearId: s.yearId }),
      ),
    ).toEqual([422, 'import_has_errors']);
    const good =
      'Cognome;Nome;Data_nascita;Codice_fiscale;Classe\nBianchi;Sara;03/05/2011;BNCSRA11E43D612X;4B\n';
    expect(
      (
        await s.secretary.post('/imports', { kind: 'students', csv: good, schoolYearId: s.yearId })
      ).json(),
    ).toEqual({ kind: 'students', created: 1, skipped: 0 });
    const guardians =
      'codice_fiscale_studente;email;nome;parentela\nBNCSRA11E43D612X;padre.bianchi@example.test;Papà Bianchi;padre\n';
    expect(
      (await s.secretary.post('/imports', { kind: 'guardians', csv: guardians })).json(),
    ).toEqual({
      kind: 'guardians',
      created: 1,
      skipped: 0,
    });
    expect(
      (await s.secretary.post('/imports', { kind: 'guardians', csv: guardians })).json(),
    ).toMatchObject({
      skipped: 1,
    });
    // All or nothing also when a row fails while importing: the office naming itself a teacher.
    const halfWrong = `email;nome\naltro.docente@example.test;Prof. Altro\n${s.secretaryEmail};Segreteria\n`;
    expect(error(await s.secretary.post('/imports', { kind: 'teachers', csv: halfWrong }))).toEqual(
      [403, 'not_for_yourself'],
    );
    const members = (await s.secretary.get('/members')).json();
    expect(members.map((m: { displayName: string }) => m.displayName)).not.toContain('Prof. Altro');
    const teachers = 'email;nome\nnuovo.docente@example.test;Prof. Nuovo\n';
    expect(
      (await s.secretary.post('/imports', { kind: 'teachers', csv: teachers })).json(),
    ).toMatchObject({
      created: 1,
    });
    expect(
      error(await s.teacher.client.post('/imports/preview', { kind: 'teachers', csv: teachers })),
    ).toEqual([403, 'role_required']);
  });

  it('exports the students of a year as CSV', async () => {
    const response = await s.secretary.get(`/exports/students?schoolYearId=${s.yearId}`);
    expect(response.headers['content-type']).toMatch(/text\/csv/);
    const lines = response.body.replace(/^﻿/, '').split('\r\n');
    expect(lines[0]).toBe('classe;cognome;nome;data_nascita;codice_fiscale;dal;al;motivo_fine');
    expect(lines.some((l) => l.startsWith('4B;Bianchi;Sara;2011-05-03;BNCSRA11E43D612X'))).toBe(
      true,
    );
  });

  // TEST-1: who must be refused.
  it('keeps the passage of year, the imports and the exports to the office', async () => {
    expect(
      error(
        await s.teacher.client.post(`/school-years/${s.yearId}/rollover/preview`, {
          label: '2028/29',
          startsOn: '2028-09-01',
          endsOn: '2029-08-31',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(
      error(
        await s.teacher.client.post('/imports', {
          kind: 'teachers',
          csv: 'Cognome;Nome;Email\nNeri;Paolo;paolo.neri@example.test\n',
        }),
      ),
    ).toEqual([403, 'role_required']);
    expect(error(await s.teacher.client.get(`/exports/students?schoolYearId=${s.yearId}`))).toEqual(
      [403, 'role_required'],
    );
  });
});
