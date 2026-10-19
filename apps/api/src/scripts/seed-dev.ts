// Development data: one school with a teacher (password) and a guardian (SPID/CIE only).
// Refuses any non-local database. Usage: pnpm --filter @registro/api seed:dev
import {
  assertLocalDatabase,
  classGroups,
  createDatabase,
  memberships,
  schools,
  schoolYears,
  students,
  subjects,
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
    await owner.db.insert(schools).values({
      id: schoolId,
      name: 'Istituto di prova',
      ministryCode: `DEV${schoolId.slice(-7)}`,
    });
    const teacherId = await createPasswordUser(auth.db, {
      email: `docente+${schoolId.slice(-6)}@example.test`,
      displayName: 'Docente di prova',
      password: DEV_PASSWORD,
    });

    await withTenant(app.db, schoolId, async (tx) => {
      const yearId = newId('schoolYear');
      await tx
        .insert(memberships)
        .values({ id: newId('membership'), schoolId, userId: teacherId, role: 'teacher' });
      await tx.insert(schoolYears).values({
        id: yearId,
        schoolId,
        label: '2026/27',
        startsOn: '2026-09-01',
        endsOn: '2027-08-31',
      });
      await tx.insert(classGroups).values({
        id: newId('classGroup'),
        schoolId,
        schoolYearId: yearId,
        level: 4,
        section: 'B',
      });
      await tx
        .insert(subjects)
        .values({ id: newId('subject'), schoolId, name: 'Storia dell’arte' });
      await tx.insert(students).values({
        id: newId('student'),
        schoolId,
        givenName: 'Studente',
        familyName: 'Di Prova',
        birthDate: '2010-05-04',
      });
    });

    console.log(`Scuola: ${schoolId}`);
    console.log(`Docente: docente+${schoolId.slice(-6)}@example.test / ${DEV_PASSWORD}`);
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
