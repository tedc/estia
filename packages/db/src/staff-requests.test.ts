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
  staffContracts,
  staffRequests,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('staff requests', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const titleId = newId('protocolClass');
  const classId = newId('protocolClass');
  const entryIds = [newId('protocolEntry'), newId('protocolEntry')];
  const absenceId = newId('staffAbsence');
  const request = (extra: Record<string, unknown> = {}) => ({
    id: newId('staffRequest'),
    schoolId: a.school.id,
    applicantId: a.teacher.id,
    kind: 'holiday' as const,
    startsOn: '2026-11-05',
    endsOn: '2026-11-06',
    deciderRole: 'principal' as const,
    protocolEntryId: entryIds[0] as string,
    ...extra,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await withTenant(dbs.app.db, a.school.id, async (tx) => {
      await tx.insert(protocolClasses).values([
        {
          id: titleId,
          schoolId: a.school.id,
          code: 'VII',
          title: 'Personale',
          createdBy: a.teacher.id,
        },
        {
          id: classId,
          schoolId: a.school.id,
          code: 'VII.4',
          title: 'Assenze',
          parentId: titleId,
          createdBy: a.teacher.id,
        },
      ]);
      for (const [i, id] of entryIds.entries())
        await tx.insert(protocolEntries).values({
          id,
          schoolId: a.school.id,
          year: 2026,
          number: i + 1,
          registeredAt: new Date('2026-10-21T08:00:00Z'),
          registeredBy: a.teacher.id,
          direction: i === 0 ? 'incoming' : 'outgoing',
          correspondent: 'Prof. Rossi',
          subject: 'Richiesta di ferie',
          classId,
        });
      await tx.insert(staffAbsences).values({
        id: absenceId,
        schoolId: a.school.id,
        userId: a.teacher.id,
        kind: 'leave',
        startsOn: '2026-11-05',
        endsOn: '2026-11-06',
        recordedBy: a.teacher.id,
      });
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps health details out and wants the shape of each kind', async () => {
    const insert = (extra: Record<string, unknown>) =>
      run((tx) => tx.insert(staffRequests).values(request(extra)));
    expect(
      await insert({
        kind: 'illness',
        status: 'recorded',
        staffAbsenceId: absenceId,
        reason: 'febbre',
      }),
    ).toMatch(/staff_requests_reason_check/);
    expect(await insert({ certificateProtocol: '12345678' })).toMatch(
      /staff_requests_certificate_check/,
    );
    expect(await insert({ kind: 'illness' })).toMatch(/staff_requests_status_check/);
    expect(await insert({ kind: 'illness', status: 'recorded' })).toMatch(
      /staff_requests_absence_check/,
    );
    expect(await insert({ kind: 'short_permit', endsOn: '2026-11-05' })).toMatch(
      /staff_requests_minutes_check/,
    );
    expect(await insert({ deciderRole: 'teacher' })).toMatch(/staff_requests_decider_check/);
    expect(
      await insert({
        kind: 'illness',
        status: 'recorded',
        staffAbsenceId: absenceId,
        certificateProtocol: '12345678',
      }),
    ).toBe('no error');
  });

  it('is decided once, with a reason to reject, and withdrawn only while pending', async () => {
    const pending = request();
    await run((tx) => tx.insert(staffRequests).values(pending));
    const decide = (values: Record<string, unknown>) =>
      run((tx) => tx.update(staffRequests).set(values).where(eq(staffRequests.id, pending.id)));
    const decision = {
      decidedBy: a.teacher.id,
      decidedAt: new Date(),
      decisionProtocolEntryId: entryIds[1],
    };
    expect(await decide({ status: 'rejected', ...decision })).toMatch(
      /staff_requests_rejection_check/,
    );
    expect(await decide({ status: 'approved', ...decision })).toMatch(
      /staff_requests_absence_check/,
    );
    expect(await decide({ status: 'approved', staffAbsenceId: absenceId })).toMatch(
      /staff_requests_decision_check/,
    );
    expect(await decide({ status: 'approved', staffAbsenceId: absenceId, ...decision })).toBe(
      'no error',
    );
    expect(await decide({ status: 'rejected', decisionReason: 'No', ...decision })).toMatch(
      /staff request already decided/,
    );
    expect(
      await decide({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'x' }),
    ).toMatch(/staff request already decided/);

    const withdrawn = request();
    await run((tx) => tx.insert(staffRequests).values(withdrawn));
    const update = (values: Record<string, unknown>) =>
      run((tx) => tx.update(staffRequests).set(values).where(eq(staffRequests.id, withdrawn.id)));
    expect(
      await update({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'x' }),
    ).toBe('no error');
    expect(await update({ status: 'approved', staffAbsenceId: absenceId, ...decision })).toMatch(
      /staff request withdrawn/,
    );
    expect(
      await run((tx) => tx.delete(staffRequests).where(eq(staffRequests.id, withdrawn.id))),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(staffRequests)
          .set({ startsOn: '2026-12-01' })
          .where(eq(staffRequests.id, withdrawn.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it('waits for the vicario when the school delegates the teachers to him (CONF-1)', async () => {
    expect(
      await run((tx) =>
        tx.insert(staffRequests).values(request({ deciderRole: 'vice_principal' })),
      ),
    ).toBe('no error');
  });

  it('lets the school choose who decides, within the known choices (CONF-1)', async () => {
    const choose = (set: Partial<typeof schools.$inferInsert>) =>
      run((tx) => tx.update(schools).set(set).where(eq(schools.id, a.school.id)));
    expect(
      await choose({
        staffAtaDecider: 'principal',
        staffTeacherDecider: 'deputy',
        staffDsgaRoles: ['school_assistant'],
      }),
    ).toBe('no error');
    expect(await choose({ staffAtaDecider: 'secretary' })).toMatch(
      /schools_staff_ata_decider_check/,
    );
    expect(await choose({ staffTeacherDecider: 'dsga' })).toMatch(
      /schools_staff_teacher_decider_check/,
    );
    expect(await choose({ staffAtaDecider: 'dsga', staffTeacherDecider: 'principal' })).toBe(
      'no error',
    );
  });

  it('lets the school choose whether the principal hears of the delegated requests (PERS-1)', async () => {
    const choose = (staffPrincipalToldOfDelegated: boolean) =>
      run((tx) =>
        tx
          .update(schools)
          .set({ staffPrincipalToldOfDelegated })
          .where(eq(schools.id, a.school.id)),
      );
    expect(await choose(true)).toBe('no error');
    expect(await choose(false)).toBe('no error');
  });

  it('stays inside its school', async () => {
    const rows = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffRequests));
    expect(rows).toEqual([]);
    expect(
      await run(
        (tx) =>
          tx
            .insert(staffRequests)
            .values(request({ schoolId: b.school.id, applicantId: b.teacher.id })),
        () => b,
      ),
    ).toMatch(/staff_requests_protocol_fk/);
  });

  it('keeps the contracts of the personnel: cancelled, never edited, inside the school', async () => {
    const contract = {
      id: newId('staffContract'),
      schoolId: a.school.id,
      userId: a.teacher.id,
      validFrom: '2026-09-01',
      serviceStartOn: '2025-09-01',
      weeklyMinutes: 1080,
      partTimePercent: 50,
      recordedBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx
          .insert(staffContracts)
          .values({ ...contract, id: newId('staffContract'), partTimePercent: 0 }),
      ),
    ).toMatch(/staff_contracts_part_time_check/);
    expect(await run((tx) => tx.insert(staffContracts).values(contract))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(staffContracts)
          .set({ partTimePercent: 100 })
          .where(eq(staffContracts.id, contract.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(staffContracts).where(eq(staffContracts.id, contract.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(staffContracts)),
    ).toEqual([]);
    expect(
      await run(
        (tx) =>
          tx
            .insert(staffContracts)
            .values({ ...contract, id: newId('staffContract'), schoolId: a.school.id }),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });
});
