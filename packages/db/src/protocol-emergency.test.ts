import { newId } from '@registro/domain';
import { eq, max } from 'drizzle-orm';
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
  protocolEmergencyEntries,
  protocolEmergencyRegisters,
  protocolEntries,
  schools,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('emergency protocol register (PROT-5)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const titleId = newId('protocolClass');
  const classId = newId('protocolClass');
  const registerId = newId('emergencyRegister');
  const emergencyEntryId = newId('emergencyEntry');

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await run(async (tx) => {
      await tx.insert(protocolClasses).values([
        { id: titleId, schoolId: a.school.id, code: 'I', title: 'Amm.', createdBy: a.teacher.id },
        {
          id: classId,
          schoolId: a.school.id,
          code: 'I.1',
          title: 'Normativa',
          parentId: titleId,
          createdBy: a.teacher.id,
        },
      ]);
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  const register = (id = registerId, school = () => a) => ({
    id,
    schoolId: school().school.id,
    year: 2026,
    number: 1,
    prefix: 'E',
    numbering: 'year',
    reason: 'Interruzione della rete',
    startedAt: new Date('2026-10-20T06:00:00Z'),
    openedBy: school().teacher.id,
  });

  it('keeps one open register per school, closed once with its end', async () => {
    expect(await run((tx) => tx.insert(protocolEmergencyRegisters).values(register()))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx
          .insert(protocolEmergencyRegisters)
          .values({ ...register(newId('emergencyRegister')), number: 2 }),
      ),
    ).toMatch(/protocol_emergency_registers_open_unique/);
    expect(
      await run((tx) =>
        tx
          .insert(protocolEmergencyRegisters)
          .values({ ...register(newId('emergencyRegister')), prefix: '1' }),
      ),
    ).toMatch(/protocol_emergency_registers_prefix_check/);
    expect(
      await run((tx) =>
        tx
          .update(protocolEmergencyRegisters)
          .set({ reason: 'Altro' })
          .where(eq(protocolEmergencyRegisters.id, registerId)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.insert(protocolEmergencyEntries).values({
          id: emergencyEntryId,
          schoolId: a.school.id,
          registerId,
          year: 2026,
          number: 1,
          registeredAt: new Date('2026-10-20T07:15:00Z'),
          registeredBy: a.teacher.id,
          direction: 'incoming',
          correspondent: 'Ufficio scolastico regionale',
          subject: 'Nota urgente',
          classId,
        }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(protocolEmergencyRegisters)
          .set({
            endedAt: new Date('2026-10-20T10:00:00Z'),
            closedAt: new Date(),
            closedBy: a.teacher.id,
          })
          .where(eq(protocolEmergencyRegisters.id, registerId)),
      ),
    ).toBe('no error');
    // Closed once: never reopened, never closed again with another end, nothing more in it.
    expect(
      await run((tx) =>
        tx
          .update(protocolEmergencyRegisters)
          .set({ endedAt: null, closedAt: null, closedBy: null })
          .where(eq(protocolEmergencyRegisters.id, registerId)),
      ),
    ).toMatch(/emergency_register_closed/);
    expect(
      await run((tx) =>
        tx
          .update(protocolEmergencyRegisters)
          .set({ endedAt: new Date('2026-10-20T11:00:00Z') })
          .where(eq(protocolEmergencyRegisters.id, registerId)),
      ),
    ).toMatch(/emergency_register_closed/);
    expect(
      await run((tx) =>
        tx.insert(protocolEmergencyEntries).values({
          id: newId('emergencyEntry'),
          schoolId: a.school.id,
          registerId,
          year: 2026,
          number: 2,
          registeredAt: new Date('2026-10-20T08:15:00Z'),
          registeredBy: a.teacher.id,
          direction: 'internal',
          correspondent: 'Ufficio',
          subject: 'Dopo la chiusura',
          classId,
        }),
      ),
    ).toMatch(/emergency_register_closed/);
  });

  it('never changes nor deletes an emergency entry, and links it once', async () => {
    expect(
      await run((tx) =>
        tx
          .update(protocolEmergencyEntries)
          .set({ subject: 'Altro' })
          .where(eq(protocolEmergencyEntries.id, emergencyEntryId)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .delete(protocolEmergencyEntries)
          .where(eq(protocolEmergencyEntries.id, emergencyEntryId)),
      ),
    ).toMatch(/permission denied/);
    const ordinary = (number: number) => ({
      id: newId('protocolEntry'),
      schoolId: a.school.id,
      year: 2026,
      number,
      registeredAt: new Date('2026-10-20T10:05:00Z'),
      registeredBy: a.teacher.id,
      direction: 'incoming' as const,
      correspondent: 'Ufficio scolastico regionale',
      subject: 'Nota urgente',
      classId,
      emergencyEntryId,
    });
    // Numbers are gapless (registro_guard_protocol_number): the next one of the school's year.
    const [last] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx
        .select({ number: max(protocolEntries.number) })
        .from(protocolEntries)
        .where(eq(protocolEntries.year, 2026)),
    );
    const next = (last?.number ?? 0) + 1;
    expect(await run((tx) => tx.insert(protocolEntries).values(ordinary(next)))).toBe('no error');
    expect(await run((tx) => tx.insert(protocolEntries).values(ordinary(next + 1)))).toMatch(
      /protocol_entries_emergency_unique/,
    );
  });

  it("keeps each school's emergency registers to itself", async () => {
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(protocolEmergencyRegisters),
    );
    expect(seen).toEqual([]);
    expect(
      await run(
        (tx) =>
          tx.insert(protocolEmergencyEntries).values({
            id: newId('emergencyEntry'),
            schoolId: b.school.id,
            registerId,
            year: 2026,
            number: 99,
            registeredAt: new Date('2026-10-20T07:15:00Z'),
            registeredBy: b.teacher.id,
            direction: 'internal',
            correspondent: 'Ufficio',
            subject: 'Di un’altra scuola',
            classId,
          }),
        () => b,
      ),
    ).toMatch(/protocol_emergency_entries_(register|class)_fk/);
  });

  it('lets the school change its emergency rules, within the allowed values', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            emergencyProtocolPrefix: 'EM',
            emergencyProtocolNumbering: 'register',
            emergencyProtocolOpeners: ['principal', 'dsga'],
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ emergencyProtocolOpeners: ['teacher'] })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_emergency_protocol_check/);
  });
});
