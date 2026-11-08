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

// SCR-2. Catholic religion (IRC) and the alternative activity get a judgement, not a grade (DPR
// 122/2009, art. 2, c. 4-5 and art. 4, c. 1): the religion teacher writes it for who attends IRC,
// the teacher of the alternative group for its members; nobody gets one otherwise. Proposed
// endpoint `POST /scrutinies/:id/religion-judgements`; the scrutinio shows `religion` per student.
// The scale of judgements is a school parameter (default below), «Da verificare» in decisions.
describe.skipIf(!HAS_TEST_DATABASE)(
  'scrutinio: judgements of religion and the alternative activity (SCR-2)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let coordinator: { userId: string; client: Client };
    let religionTeacher: { userId: string; client: Client };
    let alternativeTeacher: { userId: string; client: Client };
    let principal: { userId: string; client: Client };
    let outsider: { userId: string; client: Client };
    const ids: Record<string, string> = {};
    const judge = (client: Client, studentId: string, judgement: unknown) =>
      client.post(`/scrutinies/${ids.scrutiny}/religion-judgements`, { studentId, judgement });

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      coordinator = await addMember(s, 'class_coordinator', 'Prof. Gialli');
      religionTeacher = await addMember(s, 'teacher', 'Prof. Santi');
      alternativeTeacher = await addMember(s, 'teacher', 'Prof. Alterni');
      principal = await addMember(s, 'principal', 'Dirigente');
      outsider = await addMember(s, 'teacher', 'Prof. Esterni');
      const student = async (givenName: string, choice: string) => {
        const id = await created(
          s.secretary.post('/students', {
            givenName,
            familyName: 'Prova',
            birthDate: '2010-01-01',
          }),
        );
        await created(
          s.secretary.post('/enrollments', {
            studentId: id,
            classGroupId: s.classId,
            startsOn: '2026-09-15',
          }),
        );
        await created(
          s.secretary.post('/religion-choices', { studentId: id, schoolYearId: s.yearId, choice }),
        );
        return id;
      };
      await created(
        s.secretary.post('/religion-choices', {
          studentId: s.studentId,
          schoolYearId: s.yearId,
          choice: 'catholic_religion',
        }),
      );
      ids.alternative = await student('Marta', 'alternative_activity');
      ids.leaving = await student('Luca', 'leave_school');
      const irc = await created(s.secretary.post('/subjects', { name: 'Religione cattolica' }));
      ids.irc = irc;
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: religionTeacher.userId,
          classGroupId: s.classId,
          subjectId: irc,
          kind: 'religion',
        }),
      );
      const group = await created(
        s.secretary.post('/study-groups', {
          schoolYearId: s.yearId,
          kind: 'religion_alternative',
          name: 'Attività alternativa',
        }),
      );
      const [enrollment] = (
        await s.secretary.get(`/students/${ids.alternative}/enrollments`)
      ).json();
      await created(
        s.secretary.post(`/study-groups/${group}/members`, { enrollmentIds: [enrollment.id] }),
      );
      const alternative = await created(
        s.secretary.post('/subjects', { name: 'Attività alternativa' }),
      );
      ids.alternativeSubject = alternative;
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: alternativeTeacher.userId,
          classGroupId: s.classId,
          studyGroupId: group,
          subjectId: alternative,
        }),
      );
      // The coordinator chairs the council only while teaching in the class (isClassCoordinator).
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
      const period = await created(
        s.secretary.post(`/school-years/${s.yearId}/periods`, {
          kind: 'other',
          ordinal: 1,
          name: 'Anno',
          startsOn: '2026-09-14',
          endsOn: '2027-06-10',
        }),
      );
      ids.scrutiny = await created(
        coordinator.client.post('/scrutinies', { periodId: period, classGroupId: s.classId }),
      );
    });

    afterAll(async () => {
      await h?.close();
    });

    it('is a judgement for who attends IRC, by the religion teacher', async () => {
      expect(error(await judge(religionTeacher.client, s.studentId, 8))).toEqual([
        400,
        'validation_failed',
      ]);
      expect(error(await judge(s.teacher.client, s.studentId, 'buono'))).toEqual([
        403,
        'not_your_class',
      ]);
      await created(judge(religionTeacher.client, s.studentId, 'buono'));
    });

    it('is a judgement for the alternative activity, by its teacher', async () => {
      expect(
        error(await judge(religionTeacher.client, ids.alternative as string, 'ottimo')),
      ).toEqual([403, 'not_your_class']);
      await created(judge(alternativeTeacher.client, ids.alternative as string, 'ottimo'));
    });

    it('tells a teacher of another class nothing about who attends IRC or is in the scrutinio', async () => {
      for (const studentId of [s.studentId, ids.leaving as string])
        expect(error(await judge(outsider.client, studentId, 'buono'))).toEqual([
          403,
          'not_your_class',
        ]);
    });

    it('is nothing for who neither attends IRC nor the alternative activity', async () => {
      expect(error(await judge(religionTeacher.client, ids.leaving as string, 'buono'))).toEqual([
        422,
        'religion_judgement_not_applicable',
      ]);
      const scrutiny = (await coordinator.client.get(`/scrutinies/${ids.scrutiny}`)).json();
      const religionOf = (id: string) =>
        scrutiny.students.find((x: { studentId: string }) => x.studentId === id)?.religion;
      expect(religionOf(s.studentId)).toEqual({ kind: 'catholic_religion', judgement: 'buono' });
      expect(religionOf(ids.alternative as string)).toEqual({
        kind: 'alternative_activity',
        judgement: 'ottimo',
      });
      expect(religionOf(ids.leaving as string)).toBeNull();
      // Never among the grades that make the average, neither IRC nor the alternative activity.
      for (const student of scrutiny.students) {
        const graded = student.grades.map((g: { subjectId: string }) => g.subjectId);
        expect(graded).not.toContain(ids.irc);
        expect(graded).not.toContain(ids.alternativeSubject);
      }
    });

    it('follows the scale of the school, chosen by the presidenza', async () => {
      const path = '/school/religion-judgement-settings';
      const view = (await s.teacher.client.get(path)).json();
      expect(view.scale).toEqual(view.defaults.scale);
      expect(view.scale).toContain('buono');
      // Spelt as the scale spells it.
      await created(judge(religionTeacher.client, s.studentId, ' Distinto '));
      const scale = ['non sufficiente', 'sufficiente', 'molto', 'moltissimo'];
      expect(error(await s.teacher.client.post(path, { scale }))).toEqual([403, 'role_required']);
      expect(error(await principal.client.post(path, { scale: ['molto', 'Molto'] }))).toEqual([
        400,
        'duplicate_judgement',
      ]);
      await created(principal.client.post(path, { scale }));
      expect(error(await judge(religionTeacher.client, s.studentId, 'buono'))).toEqual([
        400,
        'judgement_not_in_scale',
      ]);
      await created(judge(religionTeacher.client, s.studentId, 'Moltissimo'));
      const scrutiny = (await coordinator.client.get(`/scrutinies/${ids.scrutiny}`)).json();
      expect(
        scrutiny.students.find((x: { studentId: string }) => x.studentId === s.studentId)?.religion,
      ).toEqual({ kind: 'catholic_religion', judgement: 'moltissimo' });
      await created(principal.client.post(path, { scale: view.defaults.scale }));
    });
  },
);
