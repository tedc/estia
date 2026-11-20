import { authAccounts, memberships } from '@registro/db';
import { mayGrantRole, newId, type Role } from '@registro/domain';
import { hashPassword } from 'better-auth/crypto';
import { createPasswordUser } from '../src/auth/accounts';
import { as, createSchool, type Harness, identitySession, passwordSession } from './harness';

const PASSWORD = 'una-password-lunga-abbastanza';
const STAFF: readonly Role[] = [
  'principal',
  'vice_principal',
  'teacher',
  'class_coordinator',
  'secretary',
  'ds_collaborator',
  'dsga',
  'admin_assistant_students',
  'admin_assistant_staff',
  'technical_assistant',
  'school_assistant',
  'digital_animator',
  'civics_referent',
  'inclusion_referent',
  'pcto_referent',
];

export type Client = ReturnType<typeof as>;

/**
 * A school ready for a module's end-to-end test, built through the public API like in
 * register.e2e.test.ts: year 2026/27, class 4ª B (and 5ª A), two subjects, a teacher of 4ª B for
 * the first subject, another teacher with no class, a student of 4ª B and her mother (SPID).
 */
export async function setUpSchool(
  h: Harness,
  options: { level?: number; annualMinutes?: number } = {},
) {
  const schoolId = await createSchool(h, 'Istituto di prova');
  const secretaryEmail = `${newId('user')}@example.test`;
  const secretaryId = await createPasswordUser(h.auth.db, {
    email: secretaryEmail,
    displayName: 'Segreteria',
    password: PASSWORD,
  });
  await h.owner.db
    .insert(memberships)
    .values({ id: newId('membership'), schoolId, userId: secretaryId, role: 'secretary' });
  const secretary = as(h, await passwordSession(h, secretaryEmail, PASSWORD), schoolId);

  const yearId = await created(
    secretary.post('/school-years', {
      label: '2026/27',
      startsOn: '2026-09-01',
      endsOn: '2027-08-31',
    }),
  );
  const classId = await created(
    secretary.post('/classes', {
      schoolYearId: yearId,
      level: options.level ?? 4,
      section: 'B',
      ...(options.annualMinutes ? { annualMinutes: options.annualMinutes } : {}),
    }),
  );
  const otherClassId = await created(
    secretary.post('/classes', { schoolYearId: yearId, level: 5, section: 'A' }),
  );
  const subjectId = await created(secretary.post('/subjects', { name: 'Storia dell’arte' }));
  const otherSubjectId = await created(secretary.post('/subjects', { name: 'Matematica' }));

  const school = { h, schoolId, secretary };
  const teacher = await addMember(school, 'teacher', 'Prof. Rossi');
  await created(
    secretary.post('/teachings', {
      schoolYearId: yearId,
      teacherId: teacher.userId,
      classGroupId: classId,
      subjectId,
    }),
  );
  const otherTeacher = await addMember(school, 'teacher', 'Prof. Bianchi');

  const studentId = await created(
    secretary.post('/students', {
      givenName: 'Giulia',
      familyName: 'Verdi',
      birthDate: '2010-03-14',
    }),
  );
  await created(
    secretary.post('/enrollments', { studentId, classGroupId: classId, startsOn: '2026-09-15' }),
  );
  const parent = await addMember(school, 'guardian', 'Mamma Verdi');
  await created(
    secretary.post('/guardianships', { studentId, userId: parent.userId, relationship: 'mother' }),
  );

  return {
    ...school,
    secretaryEmail,
    yearId,
    classId,
    otherClassId,
    subjectId,
    otherSubjectId,
    teacher,
    otherTeacher,
    studentId,
    parent,
  };
}

export type SchoolFixture = Awaited<ReturnType<typeof setUpSchool>>;

/** A new member with a role: staff sign in with a password, families with SPID. */
export async function addMember(
  school: { h: Harness; schoolId: string; secretary: Client },
  role: Role,
  displayName: string,
): Promise<{ userId: string; email: string; client: Client }> {
  const email = `${newId('user')}@example.test`;
  const staff = STAFF.includes(role);
  // Roles the office may not grant (leadership, referents) come from the principal: the fixture
  // writes them directly.
  if (!mayGrantRole(['secretary'], role)) {
    const userId = await createPasswordUser(school.h.auth.db, {
      email,
      displayName,
      password: PASSWORD,
    });
    await school.h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId: school.schoolId, userId, role });
    return {
      userId,
      email,
      client: as(school.h, await passwordSession(school.h, email, PASSWORD), school.schoolId),
    };
  }
  const response = await school.secretary.post('/members', { email, displayName, role });
  if (response.statusCode !== 201) throw new Error(`addMember: ${response.body}`);
  const userId: string = response.json().userId;
  // The person chooses their password from the invitation (SEC-2): written as the link would.
  if (staff) await choosePassword(school.h, userId, PASSWORD);
  const cookie = staff
    ? await passwordSession(school.h, email, PASSWORD)
    : await identitySession(school.h, userId, 'spid');
  return { userId, email, client: as(school.h, cookie, school.schoolId) };
}

/**
 * The password a person chose from their invitation, written as Better Auth does at the end of
 * the link: in tests there is no mailbox. Nobody else chooses it (SEC-2).
 */
export async function choosePassword(h: Harness, userId: string, password: string): Promise<void> {
  await h.auth.db.insert(authAccounts).values({
    id: newId('authAccount'),
    userId,
    providerId: 'credential',
    accountId: userId,
    password: await hashPassword(password),
  });
}

export async function created(
  request: Promise<{ statusCode: number; body: string; json: () => { id: string } }>,
): Promise<string> {
  const response = await request;
  if (response.statusCode !== 201)
    throw new Error(`expected 201, got ${response.statusCode}: ${response.body}`);
  return response.json().id;
}

export function error(response: {
  statusCode: number;
  json: () => { error?: { code: string } };
}): [number, string | undefined] {
  return [response.statusCode, response.json().error?.code];
}
