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
  compensationFunds,
  compensationLines,
  compensationVariations,
  protocolClasses,
  protocolEntries,
  staffAppointments,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('the MOF budget', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const fund = () => ({
    id: newId('compensationFund'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    kind: 'school_fund' as const,
    title: 'FIS',
    amountCents: 4_000_000,
    recordedBy: a.teacher.id,
  });
  const line = (fundId: string) => ({
    id: newId('compensationLine'),
    schoolId: a.school.id,
    fundId,
    title: 'Coordinatori di classe',
    basis: 'hourly' as const,
    hours: 10,
    hourlyRateCents: 1750,
    amountCents: 17_500,
    recordedBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('checks the amount of a line against hours and rate, or a lump sum alone', async () => {
    const f = fund();
    expect(await run((tx) => tx.insert(compensationFunds).values(f))).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(compensationLines).values({ ...line(f.id), amountCents: 17_000 }),
      ),
    ).toMatch(/compensation_lines_amount_check/);
    expect(
      await run((tx) =>
        tx.insert(compensationLines).values({ ...line(f.id), basis: 'lump_sum' as const }),
      ),
    ).toMatch(/compensation_lines_amount_check/);
    expect(
      await run((tx) =>
        tx.insert(compensationVariations).values({
          id: newId('compensationVariation'),
          schoolId: a.school.id,
          fundId: f.id,
          deltaCents: 0,
          reason: 'Nulla',
          recordedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/compensation_variations_delta_check/);
    expect(
      await run((tx) => tx.insert(compensationFunds).values({ ...fund(), amountCents: -1 })),
    ).toMatch(/compensation_funds_amount_check/);
  });

  it('is cancelled once, never edited nor deleted, and stays inside the school', async () => {
    const f = fund();
    const l = line(f.id);
    expect(await run((tx) => tx.insert(compensationFunds).values(f))).toBe('no error');
    expect(await run((tx) => tx.insert(compensationLines).values(l))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(compensationFunds).set({ amountCents: 1 }).where(eq(compensationFunds.id, f.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(compensationLines).where(eq(compensationLines.id, l.id))),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(compensationLines)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errore' })
          .where(eq(compensationLines.id, l.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(compensationFunds)),
    ).toEqual([]);
    expect(
      await run((tx) =>
        tx.insert(compensationFunds).values({ ...fund(), schoolYearId: b.year.id }),
      ),
    ).toMatch(/compensation_funds_school_year_fk/);
    expect(
      await run(
        (tx) => tx.insert(compensationLines).values({ ...line(f.id), schoolId: b.school.id }),
        () => b,
      ),
    ).toMatch(/compensation_lines_fund_fk/);
  });

  it('answers an appointment once, never a cancelled one', async () => {
    const f = fund();
    const l = line(f.id);
    const titleId = newId('protocolClass');
    const classId = newId('protocolClass');
    const entryId = newId('protocolEntry');
    expect(
      await run(async (tx) => {
        await tx.insert(compensationFunds).values(f);
        await tx.insert(compensationLines).values(l);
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
            code: 'VII.6',
            title: 'Incarichi',
            parentId: titleId,
            createdBy: a.teacher.id,
          },
        ]);
        await tx.insert(protocolEntries).values({
          id: entryId,
          schoolId: a.school.id,
          year: 2026,
          number: 1,
          registeredAt: new Date('2026-11-03T08:00:00Z'),
          registeredBy: a.teacher.id,
          direction: 'outgoing',
          correspondent: 'Docente',
          subject: 'Nomina',
          classId,
        });
      }),
    ).toBe('no error');
    const appointment = () => ({
      id: newId('staffAppointment'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      lineId: l.id,
      userId: a.teacher.id,
      title: 'Coordinatore di classe',
      duties: 'Coordina il consiglio di classe.',
      startsOn: '2026-09-01',
      endsOn: '2027-06-30',
      basis: 'lump_sum' as const,
      amountCents: 50_000,
      respondBy: '2026-11-10',
      protocolEntryId: entryId,
      issuedBy: a.teacher.id,
    });
    const one = appointment();
    const two = appointment();
    expect(await run((tx) => tx.insert(staffAppointments).values([one, two]))).toBe('no error');
    const answer = (id: string, status: 'accepted' | 'declined', declineReason: string | null) =>
      run((tx) =>
        tx
          .update(staffAppointments)
          .set({ status, answeredAt: new Date(), declineReason })
          .where(eq(staffAppointments.id, id)),
      );
    expect(await answer(one.id, 'declined', null)).toMatch(/staff_appointments_answer_check/);
    expect(await answer(one.id, 'accepted', null)).toBe('no error');
    expect(await answer(one.id, 'declined', 'Ci ho ripensato')).toMatch(/already answered/);
    expect(
      await run((tx) =>
        tx
          .update(staffAppointments)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Revocata',
          })
          .where(eq(staffAppointments.id, two.id)),
      ),
    ).toBe('no error');
    expect(await answer(two.id, 'accepted', null)).toMatch(/appointment cancelled/);
    expect(
      await run((tx) =>
        tx
          .update(staffAppointments)
          .set({ title: 'Altro' })
          .where(eq(staffAppointments.id, one.id)),
      ),
    ).toMatch(/permission denied/);
  });
});
