import { isoWeekday } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';

/** Religion choices, exemptions and standing permissions shape who is expected in the room. */
describe.skipIf(!HAS_TEST_DATABASE)('religion, exemptions and permissions, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vicePrincipal: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  const rollCall = async (slot: number) =>
    (await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${DAY}&slot=${slot}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vicePrincipal = await addMember(s, 'vice_principal', 'Vicepreside');
    const religionTeacher = await addMember(s, 'teacher', 'Prof. Gialli');
    const irc = await created(s.secretary.post('/subjects', { name: 'Religione cattolica' }));
    const post = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: religionTeacher.userId,
        classGroupId: s.classId,
        subjectId: irc,
        kind: 'religion',
      }),
    );
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: post,
        weekday: isoWeekday(DAY),
        slot: 4,
        validFrom: '2026-09-14',
      }),
    );
    ids.other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-07-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.other,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('records one religion choice per student and year, by the administration', async () => {
    const choice = (studentId: string, value: string) => ({
      studentId,
      schoolYearId: s.yearId,
      choice: value,
    });
    expect(
      error(
        await s.teacher.client.post(
          '/religion-choices',
          choice(ids.other as string, 'leave_school'),
        ),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      s.secretary.post('/religion-choices', choice(ids.other as string, 'leave_school')),
    );
    await created(s.secretary.post('/religion-choices', choice(s.studentId, 'catholic_religion')));
    expect(
      error(
        await s.secretary.post('/religion-choices', choice(s.studentId, 'alternative_activity')),
      ),
    ).toEqual([409, 'already_exists']);
    const listed = (await s.teacher.client.get(`/classes/${s.classId}/religion-choices`)).json();
    expect(listed).toHaveLength(2);
    expect(error(await s.parent.client.get(`/classes/${s.classId}/religion-choices`))).toEqual([
      403,
      'not_your_class',
    ]);
  });

  it('keeps out of the room, in religion hours only, who does not attend religion', async () => {
    const religion = await rollCall(4);
    expect(religion.religionHour).toBe(true);
    expect(
      religion.students.map(
        (x: { familyName: string; status: string; religionChoice: string | null }) => [
          x.familyName,
          x.status,
          x.religionChoice,
        ],
      ),
    ).toEqual([
      ['Bruni', 'not_attending_religion', 'leave_school'],
      ['Verdi', 'present', null],
    ]);
    const first = await rollCall(1);
    expect(first.religionHour).toBe(false);
    expect(first.students.map((x: { status: string }) => x.status)).toEqual(['present', 'present']);
  });

  it('shows exemptions in the roll call and to the family', async () => {
    await created(
      s.secretary.post('/exemptions', {
        studentId: s.studentId,
        kind: 'physical_education_practice',
        startsOn: '2026-10-01',
        endsOn: '2026-12-22',
      }),
    );
    const verdi = (await rollCall(1)).students.find(
      (x: { familyName: string }) => x.familyName === 'Verdi',
    );
    expect(verdi.exemptions).toEqual(['physical_education_practice']);
    expect((await s.parent.client.get(`/students/${s.studentId}/exemptions`)).json()).toHaveLength(
      1,
    );
    expect(error(await s.otherTeacher.client.get(`/students/${s.studentId}/exemptions`))).toEqual([
      403,
      'not_your_student',
    ]);
  });

  it('pre-fills a standing early exit, which needs no justification', async () => {
    const permission = {
      studentId: s.studentId,
      kind: 'early_exit',
      weekdays: [isoWeekday(DAY)],
      clockTime: '12:30',
      startsOn: '2026-10-01',
      endsOn: '2027-06-10',
      reason: 'Trasporto: unica corsa utile',
      countsAsDerogation: true,
    };
    expect(error(await s.secretary.post('/standing-permissions', permission))).toEqual([
      403,
      'role_required',
    ]);
    ids.permission = await created(vicePrincipal.client.post('/standing-permissions', permission));
    const verdi = (await rollCall(5)).students.find(
      (x: { familyName: string }) => x.familyName === 'Verdi',
    );
    expect(verdi.permissions).toEqual([
      { id: ids.permission, kind: 'early_exit', clockTime: '12:30' },
    ]);

    const exit = (extra: Record<string, unknown>) =>
      s.teacher.client.post('/attendance-events', {
        studentId: s.studentId,
        date: DAY,
        kind: 'early_exit',
        minutes: 30,
        standingPermissionId: ids.permission,
        ...extra,
      });
    expect(error(await exit({ date: '2026-10-22' }))).toEqual([400, 'permission_not_applicable']);
    expect(error(await exit({ authorisation: { kind: 'teacher' } }))).toEqual([
      400,
      'authorisation_not_allowed',
    ]);
    ids.exit = await created(exit({}));
    const day = (
      await s.teacher.client.get(`/classes/${s.classId}/attendance?from=${DAY}&to=${DAY}`)
    ).json();
    expect(day.find((e: { id: string }) => e.id === ids.exit)).toMatchObject({
      clockTime: '12:30',
      authorisation: { kind: 'standing_permission', by: vicePrincipal.userId },
      standingPermissionId: ids.permission,
      requiresJustification: false,
    });
    expect(
      error(
        await s.parent.client.post('/justifications', {
          attendanceEventId: ids.exit,
          reason: 'trasporto',
        }),
      ),
    ).toEqual([422, 'justification_not_required']);
    // Covered by the derogations: no minutes against the validity of the year.
    const overview = (await s.teacher.client.get(`/students/${s.studentId}/overview`)).json();
    expect(overview.validity.countedAbsentMinutes).toBe(0);
  });

  it('gathers the alternative activity in a group with its teacher and its roll call (REG-5)', async () => {
    const student = async (givenName: string, classGroupId: string, choice: string) => {
      const id = await created(
        s.secretary.post('/students', {
          givenName,
          familyName: 'Alternativa',
          birthDate: '2010-02-01',
        }),
      );
      await created(
        s.secretary.post('/enrollments', { studentId: id, classGroupId, startsOn: '2026-09-15' }),
      );
      await created(
        s.secretary.post('/religion-choices', { studentId: id, schoolYearId: s.yearId, choice }),
      );
      const [enrollment] = (await s.secretary.get(`/students/${id}/enrollments`)).json();
      return { id, enrollmentId: enrollment.id as string };
    };
    const marta = await student('Marta', s.classId, 'alternative_activity');
    const sara = await student('Sara', s.otherClassId, 'alternative_activity');
    const [bruni] = (await s.secretary.get(`/students/${ids.other}/enrollments`)).json();
    const group = await created(
      s.secretary.post('/study-groups', {
        schoolYearId: s.yearId,
        kind: 'religion_alternative',
        name: 'Attività alternativa',
      }),
    );
    // Only who chose the alternative activity: not who leaves school in those hours.
    expect(
      error(
        await s.secretary.post(`/study-groups/${group}/members`, { enrollmentIds: [bruni.id] }),
      ),
    ).toEqual([400, 'not_alternative_activity']);
    await created(
      s.secretary.post(`/study-groups/${group}/members`, {
        enrollmentIds: [marta.enrollmentId, sara.enrollmentId],
      }),
    );
    const alternativeTeacher = await addMember(s, 'teacher', 'Prof. Alterni');
    const subject = await created(s.secretary.post('/subjects', { name: 'Attività alternativa' }));
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: alternativeTeacher.userId,
        classGroupId: s.classId,
        studyGroupId: group,
        subjectId: subject,
      }),
    );
    await created(
      s.secretary.post('/attendance-events', { studentId: sara.id, date: DAY, kind: 'absence' }),
    );
    const groupRoll = (path: string) =>
      alternativeTeacher.client.get(`/study-groups/${group}/roll-call?date=${DAY}&slot=4${path}`);
    expect(
      error(await s.teacher.client.get(`/study-groups/${group}/roll-call?date=${DAY}&slot=4`)),
    ).toEqual([403, 'not_your_group']);
    const roll = (await groupRoll('')).json();
    expect(
      roll.students.map((x: { givenName: string; className: string; status: string }) => [
        x.givenName,
        x.className,
        x.status,
      ]),
    ).toEqual([
      ['Marta', '4ª B', 'present'],
      ['Sara', '5ª A', 'absent'],
    ]);
    // In the class roll call of the religion hour, Marta is with the alternative activity.
    const religion = await rollCall(4);
    expect(
      religion.students.find((x: { studentId: string }) => x.studentId === marta.id),
    ).toMatchObject({ status: 'not_attending_religion', religionChoice: 'alternative_activity' });
  });
});
