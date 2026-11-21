import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** The roles of the personnel and the capabilities they get (least privilege). */
describe.skipIf(!HAS_TEST_DATABASE)('staff roles and permissions, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  type Member = Awaited<ReturnType<typeof addMember>>;
  let dsga: Member;
  let studentsOffice: Member;
  let staffOffice: Member;
  let caretaker: Member;
  let civics: Member;
  let collaborator: Member;
  const absence = () => ({
    userId: s.teacher.userId,
    kind: 'illness',
    startsOn: DAY,
    endsOn: DAY,
    fromSlot: 1,
    toSlot: 2,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    studentsOffice = await addMember(s, 'admin_assistant_students', 'Ufficio alunni');
    staffOffice = await addMember(s, 'admin_assistant_staff', 'Ufficio personale');
    caretaker = await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    civics = await addMember(s, 'civics_referent', 'Prof.ssa Costa');
    collaborator = await addMember(s, 'ds_collaborator', 'Prof. Marino');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('tells each person the capabilities of their effective roles', async () => {
    const capabilities = async (client: Member['client']) =>
      (await client.get('/me/permissions')).json().capabilities;
    expect(await capabilities(caretaker.client)).toEqual(['staff.member']);
    expect(await capabilities(civics.client)).toEqual(['staff.member', 'civics.overview']);
    expect(await capabilities(dsga.client)).toEqual([
      'register.admin',
      'register.read',
      'staff.admin',
      'staff.member',
      'circulars.draft',
      'protocol.register',
      'protocol.cancel',
      'albo.publish',
      'albo.cancel',
      'staff_requests.decide_ata',
      'payments.manage',
      'compensation.manage',
    ]);
    expect(await capabilities(collaborator.client)).toEqual([
      'register.admin',
      'register.read',
      'staff.admin',
      'presidenza',
      'staff.member',
      'circulars.draft',
      'circulars.sign',
      'plans.deadlines',
      'protocol.register',
      'albo.publish',
      'students.special',
      'pcto.overview',
      // The presidenza acts on every class register; the DSGA above does not (SEC-7).
      'register.override',
      'audit.read',
    ]);
    expect(await capabilities(s.parent.client)).toEqual([]);
  });

  it('lets the DSGA and the personnel office record a staff absence, not the students office', async () => {
    await created(dsga.client.post('/staff-absences', absence()));
    await created(
      staffOffice.client.post('/staff-absences', { ...absence(), fromSlot: 3, toSlot: 3 }),
    );
    expect(error(await studentsOffice.client.post('/staff-absences', absence()))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await caretaker.client.post('/staff-absences', absence()))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('lets the students office create a student, not the personnel office', async () => {
    const student = { givenName: 'Marco', familyName: 'Esposito', birthDate: '2011-05-02' };
    await created(studentsOffice.client.post('/students', student));
    expect(error(await staffOffice.client.post('/students', student))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await staffOffice.client.get('/students'))).toEqual([403, 'role_required']);
  });

  it('keeps students data away from a school assistant', async () => {
    expect(error(await caretaker.client.get(`/students/${s.studentId}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
    expect(error(await caretaker.client.get('/students'))).toEqual([403, 'role_required']);
  });

  it('shows the Educazione civica referent the hours of a class they do not teach', async () => {
    const report = await civics.client.get(`/classes/${s.classId}/mandatory-hours`);
    expect(report.statusCode).toBe(200);
    expect(report.json().requirements[0]).toMatchObject({ tag: 'civic_education' });
    expect(error(await s.otherTeacher.client.get(`/classes/${s.classId}/mandatory-hours`))).toEqual(
      [403, 'not_your_class'],
    );
    expect(error(await civics.client.get(`/students/${s.studentId}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
  });

  it('lets the collaborator of the principal see the cover dashboard', async () => {
    expect((await collaborator.client.get(`/cover/dashboard?date=${DAY}`)).statusCode).toBe(200);
    expect(error(await staffOffice.client.get(`/cover/dashboard?date=${DAY}`))).toEqual([
      403,
      'role_required',
    ]);
  });
});
