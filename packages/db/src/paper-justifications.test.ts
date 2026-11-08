import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { attendanceEvents, guardianships, justifications, schools, users } from './schema';
import { withTenant } from './tenant';

/** Justifications from the booklet (HYB-4): the columns, without a database. */
describe('paper justifications: schema', () => {
  it('adds channel, paper, signer and date to justifications, with defaults for old rows', () => {
    const config = getTableConfig(justifications);
    const columns = new Map(config.columns.map((c) => [c.name, c]));
    expect(columns.get('channel')?.notNull).toBe(true);
    expect(columns.get('channel')?.default).toBe('register');
    expect(columns.get('paper_document')?.notNull).toBe(false);
    expect(columns.get('signed_by_guardian_id')?.notNull).toBe(false);
    expect(columns.get('signed_by_student')?.default).toBe(false);
    expect(columns.get('signed_on')?.getSQLType()).toBe('date');
    expect(config.foreignKeys.map((fk) => fk.getName())).toContain(
      'justifications_signed_by_guardian_fk',
    );
    expect(config.checks.map((c) => c.name)).toContain('justifications_signer_check');
    const school = new Map(getTableConfig(schools).columns.map((c) => [c.name, c]));
    expect(school.get('justification_channel')?.default).toBe('both');
  });
});

// Needs `docker compose up -d` and migration of HYB-4. Without the variables, skipped.
describe.skipIf(!HAS_TEST_DATABASE)('paper justifications', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));

  const guardianOf = async (school: SeededSchool) => {
    const userId = newId('user');
    await dbs.owner
      .insert(users)
      .values({ id: userId, email: `${userId}@example.test`, displayName: 'Genitore di prova' });
    const id = newId('guardianship');
    await dbs.owner.insert(guardianships).values({
      id,
      schoolId: school.school.id,
      studentId: school.student.id,
      userId,
      relationship: 'mother',
    });
    return id;
  };
  const absenceOf = async (school: SeededSchool) => {
    const id = newId('absence');
    await dbs.owner.insert(attendanceEvents).values({
      id,
      schoolId: school.school.id,
      studentId: school.student.id,
      date: '2026-10-19',
      kind: 'absence',
      recordedBy: school.teacher.id,
    });
    return id;
  };
  const paper = (school: SeededSchool, eventId: string, guardianId: string | null) => ({
    id: newId('justification'),
    schoolId: school.school.id,
    attendanceEventId: eventId,
    justifiedBy: school.teacher.id,
    reason: 'Motivi di famiglia',
    channel: 'paper',
    paperDocument: 'booklet',
    signedByGuardianId: guardianId,
    signedOn: '2026-10-20',
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('records a booklet signed by a guardian of the same school, never rewritten', async () => {
    const row = paper(a, await absenceOf(a), await guardianOf(a));
    expect(await run((tx) => tx.insert(justifications).values(row))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(justifications)
          .set({ signedByGuardianId: null, channel: 'register' })
          .where(eq(justifications.id, row.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(justifications)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(justifications.id, row.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(justifications).where(eq(justifications.id, row.id))),
    ).toMatch(/permission denied/);
  });

  it('refuses a guardian of another school as the signer', async () => {
    const other = await guardianOf(b);
    expect(
      await run(async (tx) => {
        await tx.insert(justifications).values(paper(a, await absenceOf(a), other));
      }),
    ).toMatch(/justifications_signed_by_guardian_fk/);
  });

  it('refuses a guardian and the student as signers together', async () => {
    const row = { ...paper(a, await absenceOf(a), await guardianOf(a)), signedByStudent: true };
    expect(await run((tx) => tx.insert(justifications).values(row))).toMatch(
      /justifications_signer_check/,
    );
  });

  it("lets the app change the school's choice", async () => {
    expect(await run((tx) => tx.update(schools).set({ justificationChannel: 'paper' }))).toBe(
      'no error',
    );
  });
});
