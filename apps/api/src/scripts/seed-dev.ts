// Development data: one school, a class of three invented students, a teacher and a secretary.
// Refuses any non-local database. Usage: pnpm --filter @registro/api seed:dev
import {
  assertLocalDatabase,
  classGroups,
  createDatabase,
  enrollments,
  memberships,
  schools,
  schoolYears,
  students,
  subjects,
  teachings,
  withTenant,
} from '@registro/db';
import { newId } from '@registro/domain';
import { createPasswordUser } from '../auth/accounts';

const DEV_PASSWORD = 'password-di-sviluppo';

async function main(): Promise<void> {
  const ownerUrl = required('MIGRATION_DATABASE_URL');
  const appUrl = required('DATABASE_URL');
  const authUrl = required('AUTH_DATABASE_URL');
  for (const url of [ownerUrl, appUrl, authUrl]) assertLocalDatabase(url);

  const owner = createDatabase(ownerUrl);
  const app = createDatabase(appUrl);
  const auth = createDatabase(authUrl);
  try {
    const schoolId = newId('school');
    const tag = schoolId.slice(-6);
    await owner.db.insert(schools).values({
      id: schoolId,
      name: 'Istituto di prova',
      ministryCode: `DEV${schoolId.slice(-7)}`,
      // Development only: the invented presidenza and office sign in with the password alone.
      // A real school asks them a second factor (SEC-4); turn it on from «Parametri» to try it.
      secondFactorRoles: [],
    });
    const teacherEmail = `docente+${tag}@example.test`;
    const secretaryEmail = `segreteria+${tag}@example.test`;
    const teacherId = await createPasswordUser(auth.db, {
      email: teacherEmail,
      displayName: 'Prof. Rossi',
      password: DEV_PASSWORD,
    });
    const secretaryId = await createPasswordUser(auth.db, {
      email: secretaryEmail,
      displayName: 'Segreteria',
      password: DEV_PASSWORD,
    });
    // The API never names a principal (only provisioning does), so the seed creates one.
    const principalEmail = `preside+${tag}@example.test`;
    const principalId = await createPasswordUser(auth.db, {
      email: principalEmail,
      displayName: 'Dirigente Anna Bianchi',
      password: DEV_PASSWORD,
    });

    await withTenant(app.db, schoolId, async (tx) => {
      const yearId = newId('schoolYear');
      const classId = newId('classGroup');
      const subjectId = newId('subject');
      await tx.insert(memberships).values([
        { id: newId('membership'), schoolId, userId: teacherId, role: 'teacher' },
        { id: newId('membership'), schoolId, userId: secretaryId, role: 'secretary' },
        { id: newId('membership'), schoolId, userId: principalId, role: 'principal' },
      ]);
      await tx.insert(schoolYears).values({
        id: yearId,
        schoolId,
        label: '2026/27',
        startsOn: '2026-09-01',
        endsOn: '2027-08-31',
      });
      await tx.insert(classGroups).values({
        id: classId,
        schoolId,
        schoolYearId: yearId,
        level: 4,
        section: 'B',
        annualMinutes: 32 * 33 * 60,
      });
      await tx.insert(subjects).values({ id: subjectId, schoolId, name: 'Storia dell’arte' });
      await tx.insert(teachings).values({
        id: newId('teaching'),
        schoolId,
        schoolYearId: yearId,
        teacherId,
        classGroupId: classId,
        subjectId,
      });
      // Invented people only: never real students in development data.
      for (const [givenName, familyName] of [
        ['Giulia', 'Verdi'],
        ['Marco', 'Neri'],
        ['Sara', 'Gialli'],
      ] as const) {
        const studentId = newId('student');
        await tx
          .insert(students)
          .values({ id: studentId, schoolId, givenName, familyName, birthDate: '2010-05-04' });
        await tx.insert(enrollments).values({
          id: newId('enrollment'),
          schoolId,
          studentId,
          classGroupId: classId,
          startsOn: '2026-09-15',
        });
      }
    });

    console.log(`Scuola: ${schoolId}`);
    console.log(`Docente: ${teacherEmail} / ${DEV_PASSWORD}`);
    console.log(`Segreteria: ${secretaryEmail} / ${DEV_PASSWORD}`);
    console.log(`Dirigente: ${principalEmail} / ${DEV_PASSWORD}`);
  } finally {
    await Promise.all([owner.close(), app.close(), auth.close()]);
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (copy .env.example to .env).`);
  return value;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
