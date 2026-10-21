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

/**
 * Special-category data (GDPR art. 9): plans, health notes. Every role that runs the register
 * (`register.admin`, which since 21/10 includes the DSGA and the students office) read
 * and wrote them; since SEC-1 the capability `students.special` decides.
 */
describe.skipIf(!HAS_TEST_DATABASE)('special-category data, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let planId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
    planId = await created(
      s.teacher.client.post(`/students/${s.studentId}/plans`, {
        kind: 'pei',
        schoolYearId: s.yearId,
        sections: { quadro_informativo: { text: 'Quadro informativo di prova' } },
        measures: [{ kind: 'compensatory', text: 'Mappe concettuali' }],
      }),
    );
    await created(
      s.secretary.post(`/students/${s.studentId}/health-notes`, {
        kind: 'life_saving_medication',
        text: 'Farmaco salvavita di prova',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the principal and the class teachers read the plan', async () => {
    expect((await principal.client.get(`/student-plans/${planId}`)).statusCode).toBe(200);
    expect((await s.teacher.client.get(`/student-plans/${planId}`)).statusCode).toBe(200);
  });

  it('keeps plans and health notes from the DSGA, who runs the accounts', async () => {
    expect(error(await dsga.client.get(`/student-plans/${planId}`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/plans`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/health-notes`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/students/${s.studentId}/disciplinary-measures`))[0]).toBe(
      403,
    );
  });

  it('leaves a trace of every refused read of a plan or a health note', async () => {
    const stranger = await addMember(s, 'guardian', 'Altro genitore');
    expect(error(await stranger.client.get(`/student-plans/${planId}`))[0]).toBe(403);
    expect(error(await stranger.client.get(`/students/${s.studentId}/plans`))[0]).toBe(403);
    expect(error(await s.parent.client.get(`/students/${s.studentId}/health-notes`))[0]).toBe(403);
    const refused = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), like(auditLog.action, '%_refused')));
    expect(
      refused.map((r) => [r.action, r.actorId, (r.details as { refused: string }).refused]),
    ).toEqual(
      expect.arrayContaining([
        ['student_plan.read_refused', stranger.userId, 'not_your_student'],
        ['student_plan.list_refused', stranger.userId, 'not_your_student'],
        ['health_note.read_refused', s.parent.userId, 'health_access_denied'],
      ]),
    );
  });

  it('counts a student who needs a PDP among the deadlines before any version', async () => {
    const luca = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-06-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: luca,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    const need = { kind: 'pdp', basis: 'dsa_diagnosis', recordedOn: '2026-10-01' };
    expect(error(await s.teacher.client.post(`/students/${luca}/plan-needs`, need))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await dsga.client.post(`/students/${luca}/plan-needs`, need))).toEqual([
      403,
      'special_data_denied',
    ]);
    const owed = async () =>
      (await principal.client.get(`/plan-deadlines?schoolYearId=${s.yearId}`))
        .json()
        .filter((r: { studentId: string }) => r.studentId === luca);
    expect(await owed()).toEqual([]);
    const id = await created(s.secretary.post(`/students/${luca}/plan-needs`, need));
    expect((await owed()).map((r: { kind: string }) => r.kind)).toContain('pdp');
    // The class teachers read the need, families do not.
    expect((await s.teacher.client.get(`/students/${luca}/plan-needs`)).json()).toMatchObject([
      { id, kind: 'pdp', basis: 'dsa_diagnosis' },
    ]);
    expect(error(await s.parent.client.get(`/students/${luca}/plan-needs`))[0]).toBe(403);
  });

  it('keeps the files of a PEI to who may read the PEI', async () => {
    const PDF = Buffer.from('%PDF-1.7\n9 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const query = `ownerKind=student_plan&ownerId=${planId}&filename=diagnosi.pdf`;
    const upload = await s.teacher.client.postBytes(`/attachments?${query}`, PDF);
    expect(upload.statusCode).toBe(201);
    const file = upload.json().id;
    const list = `/attachments?ownerKind=student_plan&ownerId=${planId}`;
    // The family reads its child's PEI and its files; nobody else outside the class.
    expect((await s.parent.client.get(`/attachments/${file}/content`)).statusCode).toBe(200);
    const stranger = await addMember(s, 'guardian', 'Genitore estraneo');
    expect(error(await stranger.client.get(`/attachments/${file}/content`))[0]).toBe(403);
    expect(error(await stranger.client.get(list))[0]).toBe(403);
    expect(error(await s.otherTeacher.client.get(`/attachments/${file}/content`))[0]).toBe(403);
    expect(error(await dsga.client.get(`/attachments/${file}/content`))[0]).toBe(403);
    // A family reads, never attaches.
    expect(error(await s.parent.client.postBytes(`/attachments?${query}`, PDF))[0]).toBe(403);
  });
});
