import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  startHarness,
} from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// The student of age signs their own plan (signature with `role: 'self'`), and the approval of a PEI
// records who of the GLO was present, members without an account included (the ASL specialist,
// an external expert), from the attendance of its meeting. Who signs for an adult student is a law
// rule: if uncertain, a school parameter with a «Da verificare» entry in docs/decisions.md.
describe.skipIf(!HAS_TEST_DATABASE)(
  'signature of the adult student and presence in the GLO (PLAN-5)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    const ids: Record<string, string> = {};
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      // A student of age, with the account they sign in with.
      ids.adult = await created(
        s.secretary.post('/students', {
          givenName: 'Marta',
          familyName: 'Grandi',
          birthDate: '2006-02-01',
        }),
      );
      await created(
        s.secretary.post('/enrollments', {
          studentId: ids.adult,
          classGroupId: s.classId,
          startsOn: '2026-09-15',
        }),
      );
      const account = (
        await s.secretary.post(`/students/${ids.adult}/account`, {
          email: 'marta.grandi.studente@example.test',
        })
      ).json();
      ids.adultUser = account.userId;
      ids.glo = await created(
        s.secretary.post('/bodies', {
          schoolYearId: s.yearId,
          kind: 'glo',
          name: 'GLO di Marta',
          studentId: ids.adult,
        }),
      );
      // A member of the GLO without an account: the specialist of the local health service.
      await created(
        s.secretary.post(`/bodies/${ids.glo}/members`, {
          displayName: 'Dott.ssa Neri (ASL)',
          qualification: 'Specialista ASL',
          role: 'member',
          startsOn: '2026-09-01',
        }),
      );
      ids.meeting = await created(
        s.secretary.post(`/bodies/${ids.glo}/meetings`, {
          scheduledAt: inDays(30),
          place: 'Aula 3',
          agenda: ['Approvazione del PEI'],
          notify: false,
        }),
      );
      ids.plan = await created(
        s.teacher.client.post(`/students/${ids.adult}/plans`, {
          kind: 'pei',
          schoolYearId: s.yearId,
          sections: { quadro_informativo: { text: 'Quadro' } },
          measures: [],
        }),
      );
    });

    afterAll(async () => {
      await h?.close();
    });

    it('records who of the GLO was present, members without an account too', async () => {
      const meeting = (await s.secretary.get(`/body-meetings/${ids.meeting}`)).json();
      const asl = meeting.attendance.find(
        (a: { displayName: string }) => a.displayName === 'Dott.ssa Neri (ASL)',
      );
      expect(asl).toMatchObject({ userId: null, qualification: 'Specialista ASL' });
      await created(
        s.secretary.post(`/body-meetings/${ids.meeting}/attendance`, {
          entries: [{ attendanceId: asl.id, present: true }],
        }),
      );
      await created(
        s.secretary.post(`/student-plans/${ids.plan}/approve`, {
          stage: 'initial',
          decidedOn: '2026-10-01',
          meetingId: ids.meeting,
        }),
      );
      const plan = (await s.secretary.get(`/student-plans/${ids.plan}`)).json();
      expect(plan.approval.presentMembers).toEqual(
        expect.arrayContaining([expect.objectContaining({ displayName: 'Dott.ssa Neri (ASL)' })]),
      );
      // Only who was present: the convened without a recorded presence stay out.
      expect(plan.approval.presentMembers).toEqual([
        {
          userId: null,
          displayName: 'Dott.ssa Neri (ASL)',
          role: 'member',
          qualification: 'Specialista ASL',
        },
      ]);
    });

    it('is signed by the student of age, once', async () => {
      const student = as(h, await identitySession(h, ids.adultUser as string, 'spid'), s.schoolId);
      await created(student.post(`/student-plans/${ids.plan}/sign`, { kind: 'signed' }));
      expect(
        error(await student.post(`/student-plans/${ids.plan}/sign`, { kind: 'signed' })),
      ).toEqual([422, 'plan_already_signed']);
      const plan = (await student.get(`/student-plans/${ids.plan}`)).json();
      expect(plan.signatures).toEqual([
        expect.objectContaining({ userId: ids.adultUser, kind: 'signed', role: 'self' }),
      ]);
    });

    it('lets the guardians of the student of age sign too, unless the school says otherwise', async () => {
      const principal = await addMember(s, 'principal', 'Dirigente');
      const father = await addMember(s, 'guardian', 'Papà Grandi');
      await created(
        s.secretary.post('/guardianships', {
          studentId: ids.adult,
          userId: father.userId,
          relationship: 'father',
        }),
      );
      await created(
        principal.client.post('/school/plan-signature-settings', { adultSigners: 'student' }),
      );
      expect(
        error(await father.client.post(`/student-plans/${ids.plan}/sign`, { kind: 'signed' })),
      ).toEqual([403, 'plan_signature_denied']);
      await created(
        principal.client.post('/school/plan-signature-settings', {
          adultSigners: 'student_and_guardians',
        }),
      );
      await created(
        father.client.post(`/student-plans/${ids.plan}/sign`, { kind: 'acknowledged' }),
      );
      const plan = (await father.client.get(`/student-plans/${ids.plan}`)).json();
      expect(plan.signatures).toEqual([
        expect.objectContaining({ userId: ids.adultUser, role: 'self' }),
        expect.objectContaining({ userId: father.userId, kind: 'acknowledged', role: 'guardian' }),
      ]);
    });
  },
);
