import { memberships } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  as,
  createSchool,
  HAS_TEST_DATABASE,
  type Harness,
  identitySession,
  passwordSession,
  startHarness,
} from '../../test/harness';
import { choosePassword } from '../../test/school';
import { createPasswordUser } from '../auth/accounts';

const PASSWORD = 'una-password-lunga-abbastanza';
const DAY = '2026-10-19';

/**
 * A school year in one run: the secretary builds the school, a teacher keeps the register, a
 * parent (SPID) reads it. Every step goes through the public API.
 */
describe.skipIf(!HAS_TEST_DATABASE)('register, end to end', () => {
  let h: Harness;
  let schoolId: string;
  let secretary: ReturnType<typeof as>;
  let teacher: ReturnType<typeof as>;
  let otherTeacher: ReturnType<typeof as>;
  let parent: ReturnType<typeof as>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    schoolId = await createSchool(h, 'IPSEOA di prova');
    // The first administrator is created outside the API (it is how a school is set up).
    const secretaryEmail = `${newId('user')}@example.test`;
    const secretaryId = await createPasswordUser(h.auth.db, {
      email: secretaryEmail,
      displayName: 'Segreteria',
      password: PASSWORD,
    });
    await h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId, userId: secretaryId, role: 'secretary' });
    secretary = as(h, await passwordSession(h, secretaryEmail, PASSWORD), schoolId);
  });

  afterAll(async () => {
    await h?.close();
  });

  it('the secretary builds the school', async () => {
    ids.year = await created(
      secretary.post('/school-years', {
        label: '2026/27',
        startsOn: '2026-09-01',
        endsOn: '2027-08-31',
      }),
    );
    ids.class = await created(
      secretary.post('/classes', {
        schoolYearId: ids.year,
        level: 4,
        section: 'B',
        annualMinutes: 32 * 33 * 60,
      }),
    );
    ids.otherClass = await created(
      secretary.post('/classes', { schoolYearId: ids.year, level: 5, section: 'A' }),
    );
    ids.art = await created(secretary.post('/subjects', { name: 'Storia dell’arte' }));
    ids.maths = await created(secretary.post('/subjects', { name: 'Matematica' }));

    const teacherEmail = `${newId('user')}@example.test`;
    const added = await secretary.post('/members', {
      email: teacherEmail,
      displayName: 'Prof. Rossi',
      role: 'teacher',
    });
    expect(added.statusCode).toBe(201);
    ids.teacher = added.json().userId;
    await choosePassword(h, ids.teacher as string, PASSWORD);
    await created(
      secretary.post('/teachings', {
        schoolYearId: ids.year,
        teacherId: ids.teacher,
        classGroupId: ids.class,
        subjectId: ids.art,
      }),
    );
    teacher = as(h, await passwordSession(h, teacherEmail, PASSWORD), schoolId);

    const otherEmail = `${newId('user')}@example.test`;
    const other = await secretary.post('/members', {
      email: otherEmail,
      displayName: 'Prof. Bianchi',
      role: 'teacher',
    });
    await choosePassword(h, other.json().userId, PASSWORD);
    otherTeacher = as(h, await passwordSession(h, otherEmail, PASSWORD), schoolId);

    ids.student = await created(
      secretary.post('/students', {
        givenName: 'Giulia',
        familyName: 'Verdi',
        birthDate: '2010-03-14',
        taxCode: 'VRDGLI10C54D612X',
      }),
    );
    await created(
      secretary.post('/enrollments', {
        studentId: ids.student,
        classGroupId: ids.class,
        startsOn: '2026-09-15',
      }),
    );

    const parentAdded = await secretary.post('/members', {
      email: `${newId('user')}@example.test`,
      displayName: 'Mamma Verdi',
      role: 'guardian',
    });
    expect(parentAdded.statusCode).toBe(201);
    ids.parent = parentAdded.json().userId;
    await created(
      secretary.post('/guardianships', {
        studentId: ids.student,
        userId: ids.parent,
        relationship: 'mother',
      }),
    );
    parent = as(h, await identitySession(h, ids.parent as string, 'spid'), schoolId);
  });

  it('refuses a password chosen by the office, for a parent or a teacher (SEC-2)', async () => {
    for (const role of ['guardian', 'teacher']) {
      const response = await secretary.post('/members', {
        email: `${newId('user')}@example.test`,
        displayName: 'Papà',
        role,
        password: PASSWORD,
      });
      expect(error(response)).toEqual([400, 'password_not_accepted']);
    }
  });

  it('refuses structure changes from a teacher', async () => {
    expect(error(await teacher.post('/subjects', { name: 'Nuova materia' }))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('the teacher records and signs a lesson', async () => {
    ids.lesson = await created(
      teacher.post('/lessons', {
        classGroupId: ids.class,
        subjectId: ids.art,
        date: DAY,
        slot: 2,
        topic: 'Il Partenone',
      }),
    );
    const lessons = (
      await teacher.get(`/classes/${ids.class}/lessons?from=${DAY}&to=${DAY}`)
    ).json();
    expect(lessons).toMatchObject([
      { id: ids.lesson, topic: 'Il Partenone', signedBy: [ids.teacher], cancellation: null },
    ]);
  });

  it('keeps teachers to their own classes and subjects', async () => {
    expect(error(await otherTeacher.get(`/classes/${ids.class}/lessons`))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(
      error(
        await teacher.post('/grades', {
          studentId: ids.student,
          subjectId: ids.maths,
          date: DAY,
          kind: 'oral',
          written: '7',
        }),
      ),
    ).toEqual([403, 'not_your_class']);
  });

  it('reads grades with the school scale', async () => {
    ids.grade = await created(
      teacher.post('/grades', {
        studentId: ids.student,
        subjectId: ids.art,
        date: DAY,
        kind: 'oral',
        written: '6+',
      }),
    );
    await created(
      teacher.post('/grades', {
        studentId: ids.student,
        subjectId: ids.art,
        date: DAY,
        kind: 'written',
        written: '8',
        weight: 2,
      }),
    );
    const grades = (await teacher.get(`/classes/${ids.class}/grades?subjectId=${ids.art}`)).json();
    expect(grades.map((g: { written: string; value: number }) => [g.written, g.value])).toEqual([
      ['6+', 6.25],
      ['8', 8],
    ]);
    expect(
      error(
        await teacher.post('/grades', {
          studentId: ids.student,
          subjectId: ids.art,
          date: DAY,
          kind: 'oral',
          written: 'sei',
        }),
      ),
    ).toEqual([422, 'grade_unrecognized']);
  });

  it('cancels a grade once, with a reason', async () => {
    expect(
      (
        await teacher.post(`/grades/${ids.grade}/cancel`, {
          reason: 'voto messo alla studentessa sbagliata',
        })
      ).statusCode,
    ).toBe(201);
    expect(
      error(await teacher.post(`/grades/${ids.grade}/cancel`, { reason: 'di nuovo' })),
    ).toEqual([422, 'rule_violated']);
    expect(
      error(await otherTeacher.post(`/grades/${ids.grade}/cancel`, { reason: 'non mio' })),
    ).toEqual([403, 'not_your_grade']);
  });

  it('records attendance with the right shape', async () => {
    ids.absence = await created(
      teacher.post('/attendance-events', { studentId: ids.student, date: DAY, kind: 'absence' }),
    );
    expect(
      error(
        await teacher.post('/attendance-events', {
          studentId: ids.student,
          date: DAY,
          kind: 'late_entry',
        }),
      ),
    ).toEqual([400, 'minutes_required']);
    await created(
      teacher.post('/attendance-events', {
        studentId: ids.student,
        date: '2026-10-20',
        kind: 'late_entry',
        minutes: 20,
      }),
    );
  });

  it('lets the parent justify and the teacher accept', async () => {
    ids.justification = await created(
      parent.post('/justifications', { attendanceEventId: ids.absence, reason: 'visita medica' }),
    );
    expect(
      error(
        await parent.post('/justifications', {
          attendanceEventId: ids.absence,
          reason: 'di nuovo',
        }),
      ),
    ).toEqual([400, 'already_justified']);
    expect(
      error(
        await teacher.post(`/justifications/${ids.justification}/accept`, {
          countsAsDerogation: true,
        }),
      ),
    ).toEqual([403, 'derogation_requires_coordinator']);
    expect((await teacher.post(`/justifications/${ids.justification}/accept`, {})).statusCode).toBe(
      201,
    );
    expect(error(await teacher.post(`/justifications/${ids.justification}/accept`, {}))).toEqual([
      422,
      'rule_violated',
    ]);
  });

  it('writes a note for one student', async () => {
    ids.note = await created(
      teacher.post('/notes', {
        classGroupId: ids.class,
        kind: 'didactic',
        date: DAY,
        text: 'Ottimo intervento sul Partenone',
        studentIds: [ids.student],
      }),
    );
    await created(
      teacher.post('/notes', {
        classGroupId: ids.class,
        kind: 'disciplinary',
        date: DAY,
        text: 'Solo per i docenti',
        visibleToFamily: false,
      }),
    );
  });

  it('shows the parent what families may see, and nothing else', async () => {
    const response = await parent.get(`/students/${ids.student}/overview`);
    expect(response.statusCode).toBe(200);
    const overview = response.json();
    expect(overview.grades.map((g: { written: string }) => g.written)).toEqual(['8']);
    expect(overview.averages).toEqual([
      { subjectId: ids.art, subjectName: 'Storia dell’arte', average: 8, gradeCount: 1 },
    ]);
    expect(overview.attendance.find((a: { id: string }) => a.id === ids.absence)).toMatchObject({
      justified: true,
    });
    expect(overview.notes.map((n: { text: string }) => n.text)).toEqual([
      'Ottimo intervento sul Partenone',
    ]);
    // The absence day had one 60-minute lesson; the late entry 20 minutes.
    expect(overview.validity).toMatchObject({ status: 'ok', countedAbsentMinutes: 80 });
  });

  it('shows the teacher everything, cancellations included', async () => {
    const overview = (await teacher.get(`/students/${ids.student}/overview`)).json();
    expect(overview.grades).toHaveLength(2);
    expect(overview.grades[0].cancellation).toMatchObject({
      reason: 'voto messo alla studentessa sbagliata',
    });
    expect(overview.notes).toHaveLength(2);
  });

  it("lists the parent's children", async () => {
    expect((await parent.get('/me/students')).json()).toEqual([
      expect.objectContaining({
        id: ids.student,
        givenName: 'Giulia',
        familyName: 'Verdi',
        relation: 'guardian',
      }),
    ]);
  });

  it("refuses another family's student", async () => {
    const strangerId = await created(
      secretary.post('/students', {
        givenName: 'Altro',
        familyName: 'Studente',
        birthDate: '2010-01-01',
      }),
    );
    expect(error(await parent.get(`/students/${strangerId}/overview`))).toEqual([
      403,
      'not_your_student',
    ]);
  });

  it('turns database rules into stable errors', async () => {
    const response = await secretary.post('/enrollments', {
      studentId: ids.student,
      classGroupId: ids.otherClass,
      startsOn: '2026-10-01',
    });
    expect(error(response)).toEqual([400, 'already_enrolled']);
    const duplicate = await secretary.post('/subjects', { name: 'Matematica' });
    expect(error(duplicate)).toEqual([409, 'already_exists']);
  });

  it('validates input with field messages', async () => {
    const response = await teacher.post('/lessons', {
      classGroupId: 'cls_bad',
      subjectId: ids.art,
      date: '19/10/2026',
      slot: 0,
    });
    expect(error(response)).toEqual([400, 'validation_failed']);
    expect(response.json().error.message).toMatch(/classGroupId/);
  });
});

async function created(
  request: Promise<{ statusCode: number; body: string; json: () => { id: string } }>,
): Promise<string> {
  const response = await request;
  if (response.statusCode !== 201)
    throw new Error(`expected 201, got ${response.statusCode}: ${response.body}`);
  return response.json().id;
}

function error(response: {
  statusCode: number;
  json: () => { error?: { code: string } };
}): [number, string | undefined] {
  return [response.statusCode, response.json().error?.code];
}
