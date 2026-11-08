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
import { protocolClasses, protocolEntries, schools, staffCertificates } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('certificates of the personnel (PERS-11)', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  let entryId: string;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const certificate = (extra: Partial<typeof staffCertificates.$inferInsert> = {}) => ({
    id: newId('staffCertificate'),
    schoolId: a.school.id,
    userId: a.teacher.id,
    kind: 'service' as const,
    form: 'paper' as const,
    title: 'Certificato di servizio',
    content: { periods: [] },
    protocolEntryId: entryId,
    issuedBy: a.teacher.id,
    ...extra,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    const titleId = newId('protocolClass');
    const classId = newId('protocolClass');
    entryId = newId('protocolEntry');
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
          code: 'VII.2',
          title: 'Carriera',
          parentId: titleId,
          createdBy: a.teacher.id,
        },
      ]);
      await tx.insert(protocolEntries).values({
        id: entryId,
        schoolId: a.school.id,
        year: 2026,
        number: 1,
        registeredAt: new Date('2026-11-08T08:00:00Z'),
        registeredBy: a.teacher.id,
        direction: 'outgoing',
        correspondent: 'Docente',
        subject: 'Certificato di servizio',
        classId,
      });
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps a certificate to its school, never edited nor deleted, only cancelled once', async () => {
    const c = certificate();
    expect(await run((tx) => tx.insert(staffCertificates).values(c))).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(staffCertificates).set({ title: 'Altro' }).where(eq(staffCertificates.id, c.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.delete(staffCertificates).where(eq(staffCertificates.id, c.id))),
    ).toMatch(/permission denied/);
    const cancel = () =>
      run((tx) =>
        tx
          .update(staffCertificates)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Errato' })
          .where(eq(staffCertificates.id, c.id)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).not.toBe('no error');
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(staffCertificates),
    );
    expect(seen).toEqual([]);
  });

  it('wants the fingerprint and the file of a digital act, none on paper', async () => {
    expect(
      await run((tx) => tx.insert(staffCertificates).values(certificate({ form: 'digital' }))),
    ).toMatch(/staff_certificates_form_check/);
    const id = newId('staffCertificate');
    expect(
      await run((tx) =>
        tx.insert(staffCertificates).values(
          certificate({
            id,
            form: 'digital',
            storageKey: `${a.school.id}/${id}`,
            documentSha256: 'a'.repeat(64),
          }),
        ),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.insert(staffCertificates).values(certificate({ documentSha256: 'a'.repeat(64) })),
      ),
    ).toMatch(/staff_certificates_form_check/);
  });

  it('points only at a protocol entry of its own school', async () => {
    expect(
      await run(
        (tx) =>
          tx
            .insert(staffCertificates)
            .values(certificate({ schoolId: b.school.id, userId: b.teacher.id })),
        () => b,
      ),
    ).toMatch(/staff_certificates_protocol_fk/);
  });

  it('lets the presidenza change the school policy', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ staffCertificatePolicy: { defaultForm: 'paper' } })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
