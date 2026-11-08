import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  protocolClasses,
  protocolEntries,
  schools,
  staffAbsences,
  staffDecrees,
  staffRequests,
} from './schema';
import { withTenant } from './tenant';

/** The decree of an absence (PERS-12): one per request, of its own school, never edited. */
describe.skipIf(!HAS_TEST_DATABASE)('staff decrees', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const classId = newId('protocolClass');
  const entryIds = [newId('protocolEntry'), newId('protocolEntry')];
  const requestId = newId('staffRequest');
  const decree = (extra: Record<string, unknown> = {}) => {
    const id = newId('staffDecree');
    return {
      id,
      schoolId: a.school.id,
      staffRequestId: requestId,
      protocolEntryId: entryIds[1] as string,
      sizeBytes: 1200,
      sha256: 'a'.repeat(64),
      storageKey: `${a.school.id}/${id}`,
      issuedBy: a.teacher.id,
      ...extra,
    };
  };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await withTenant(dbs.app.db, a.school.id, async (tx) => {
      await tx.insert(protocolClasses).values({
        id: classId,
        schoolId: a.school.id,
        code: 'VII',
        title: 'Personale',
        createdBy: a.teacher.id,
      });
      for (const [i, id] of entryIds.entries())
        await tx.insert(protocolEntries).values({
          id,
          schoolId: a.school.id,
          year: 2026,
          number: i + 1,
          registeredAt: new Date('2026-11-08T08:00:00Z'),
          registeredBy: a.teacher.id,
          direction: i === 0 ? 'incoming' : 'outgoing',
          correspondent: 'Prof. Rossi',
          subject: 'Istanza del personale',
          classId,
        });
      const absenceId = newId('staffAbsence');
      await tx.insert(staffAbsences).values({
        id: absenceId,
        schoolId: a.school.id,
        userId: a.teacher.id,
        kind: 'illness',
        startsOn: '2026-11-02',
        endsOn: '2026-11-04',
        recordedBy: a.teacher.id,
      });
      await tx.insert(staffRequests).values({
        id: requestId,
        schoolId: a.school.id,
        applicantId: a.teacher.id,
        kind: 'illness',
        startsOn: '2026-11-02',
        endsOn: '2026-11-04',
        deciderRole: 'principal',
        status: 'recorded',
        protocolEntryId: entryIds[0] as string,
        staffAbsenceId: absenceId,
      });
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one decree per request, with a real hash, never edited nor deleted', async () => {
    const first = decree();
    expect(await run((tx) => tx.insert(staffDecrees).values(decree({ sha256: 'x' })))).toMatch(
      /staff_decrees_sha256_check/,
    );
    expect(await run((tx) => tx.insert(staffDecrees).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(staffDecrees).values(decree()))).toMatch(
      /staff_decrees_request_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(staffDecrees)
          .set({ sha256: 'b'.repeat(64) })
          .where(eq(staffDecrees.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(staffDecrees).where(eq(staffDecrees.id, first.id)))).toMatch(
      /permission denied/,
    );
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffDecrees));
    expect(seen).toEqual([]);
  });

  it('points only at a request of its own school', async () => {
    expect(
      await run(
        (tx) =>
          tx.insert(staffDecrees).values(
            decree({
              schoolId: b.school.id,
              storageKey: `${b.school.id}/${newId('staffDecree')}`,
            }),
          ),
        () => b,
      ),
    ).toMatch(/staff_decrees_request_fk|staff_decrees_protocol_fk/);
  });

  it('lets the school change how absences count', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ staffAbsenceRules: { withheldKinds: ['strike'], decreeOnApproval: true } })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ staffAbsenceRules: ['strike'] as unknown as Record<string, unknown> })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_staff_absence_rules_check/);
  });
});
