import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { as, type Harness, identitySession, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// TASK FAM-1: togli lo skip e fallo passare.
// The student of age decides, area by area, what their guardians still see: proposed
// `POST /students/:id/guardian-consent` (only the student themselves) with
// `{ record: boolean, communications: boolean }`; without a choice the school's default
// (`adultGuardianAccess`, `POST /school/guardian-settings`) applies, as today. The choice is an
// act: a new one replaces it, the old one stays. It must go through `guardianMayAct`
// (apps/api/src/common/guardians.ts), so every module follows it. «Da verificare»: GDPR art. 8
// and the age of majority for school data; a decision in docs/decisions.md.
// Permission tests that must stay green: apps/api/src/families/families.e2e.test.ts (the adult
// student's guardian with `communications_only`, `not_your_student`), apps/api/src/worker/
// deliver.e2e.test.ts (`recipient_no_longer_allowed`).
describe.skip('families: the student of age chooses by area (FAM-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let student: Client;
  let mother: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    // Of age since 1 January 2026.
    ids.adult = await created(
      s.secretary.post('/students', {
        givenName: 'Marco',
        familyName: 'Neri',
        birthDate: '2008-01-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.adult,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    mother = await addMember(s, 'guardian', 'Mamma Neri');
    await created(
      s.secretary.post('/guardianships', {
        studentId: ids.adult,
        userId: mother.userId,
        relationship: 'mother',
      }),
    );
    const linked = await s.secretary.post(`/students/${ids.adult}/account`, {
      email: 'marco.neri.studente@example.test',
    });
    student = as(h, await identitySession(h, linked.json().userId, 'spid'), s.schoolId);
  });

  afterAll(async () => {
    await h?.close();
  });

  it("follows the school's default until the student chooses", async () => {
    // The default of the school: full access.
    expect((await mother.client.get(`/students/${ids.adult}/overview`)).statusCode).toBe(200);
  });

  it('takes the grades away from the parents and leaves the communications', async () => {
    const consent = { record: false, communications: true };
    expect(
      error(await mother.client.post(`/students/${ids.adult}/guardian-consent`, consent)),
    ).toEqual([403, 'not_your_student']);
    expect(
      error(await s.secretary.post(`/students/${ids.adult}/guardian-consent`, consent)),
    ).toEqual([403, 'not_your_student']);
    await created(student.post(`/students/${ids.adult}/guardian-consent`, consent));
    expect(error(await mother.client.get(`/students/${ids.adult}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
    const id = await created(
      s.teacher.client.post('/communications', {
        title: 'Uscita anticipata',
        body: 'Venerdì le lezioni terminano alle 12.',
        audience: { scope: 'class', classGroupId: s.classId, include: ['guardians'] },
      }),
    );
    const mine = (await mother.client.get('/me/communications')).json();
    expect(mine.map((c: { id: string }) => c.id)).toContain(id);
    // The choice is the student's: the school's default no longer applies to them.
    const guardians = (await s.secretary.get(`/students/${ids.adult}/guardians`)).json();
    expect(guardians).toMatchObject({ studentConsent: { record: false, communications: true } });
  });
});
