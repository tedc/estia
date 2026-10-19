import { newId } from '@registro/domain';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { createDatabase, type DatabaseHandle } from '../src/client';
import * as schema from '../src/schema';
import { assertTestDatabase } from '../src/test-guard';

export const APP_URL = process.env.TEST_DATABASE_URL;
export const OWNER_URL = process.env.TEST_MIGRATION_DATABASE_URL;
export const AUTH_URL = process.env.TEST_AUTH_DATABASE_URL;
export const HAS_TEST_DATABASE = Boolean(APP_URL && OWNER_URL && AUTH_URL);

/** Connections as the owner (seeds, bypasses RLS), the application role and the auth role. */
export interface TestDatabases {
  owner: ReturnType<typeof drizzle<typeof schema>>;
  app: DatabaseHandle;
  auth: DatabaseHandle;
  close: () => Promise<void>;
}

export function connectTestDatabases(): TestDatabases {
  assertTestDatabase(APP_URL as string);
  assertTestDatabase(OWNER_URL as string);
  assertTestDatabase(AUTH_URL as string);
  const pool = new Pool({ connectionString: OWNER_URL });
  const app = createDatabase(APP_URL as string);
  const auth = createDatabase(AUTH_URL as string);
  return {
    owner: drizzle(pool, { schema }),
    app,
    auth,
    close: async () => {
      await app.close();
      await auth.close();
      await pool.end();
    },
  };
}

/** A school with the minimum around it: a year, a class, a subject, a teacher, a student. */
export async function seedSchool(owner: TestDatabases['owner'], name: string) {
  const school = { id: newId('school'), name, ministryCode: `TEST${newId('school').slice(-8)}` };
  const teacher = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    displayName: 'Docente di prova',
  };
  const year = {
    id: newId('schoolYear'),
    schoolId: school.id,
    label: '2026/27',
    startsOn: '2026-09-01',
    endsOn: '2027-08-31',
  };
  const classGroup = {
    id: newId('classGroup'),
    schoolId: school.id,
    schoolYearId: year.id,
    level: 4,
    section: 'B',
  };
  const subject = { id: newId('subject'), schoolId: school.id, name: 'Storia dell’arte' };
  const student = {
    id: newId('student'),
    schoolId: school.id,
    givenName: 'Studente',
    familyName: 'Di Prova',
    birthDate: '2010-05-04',
  };

  await owner.insert(schema.schools).values(school);
  await owner.insert(schema.users).values(teacher);
  await owner
    .insert(schema.memberships)
    .values({ id: newId('membership'), schoolId: school.id, userId: teacher.id, role: 'teacher' });
  await owner.insert(schema.schoolYears).values(year);
  await owner.insert(schema.classGroups).values(classGroup);
  await owner.insert(schema.subjects).values(subject);
  await owner.insert(schema.students).values(student);
  return { school, teacher, year, classGroup, subject, student };
}

export type SeededSchool = Awaited<ReturnType<typeof seedSchool>>;

/** Drizzle wraps the driver error: the Postgres reason is in `cause`. */
export async function databaseErrorOf(work: Promise<unknown>): Promise<string> {
  const error = await work.then(
    () => undefined,
    (e: unknown) => e,
  );
  if (!(error instanceof Error)) return 'no error';
  return error.cause instanceof Error ? error.cause.message : error.message;
}
