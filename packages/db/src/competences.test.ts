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
import { competenceCertificates, competenceModels } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('certification of competences', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing certificate per student and year, issued once, never edited', async () => {
    const model = {
      id: newId('competenceModel'),
      schoolId: a.school.id,
      name: 'Modello',
      reference: 'DM 9/2010',
      definition: {},
      createdBy: a.teacher.id,
    };
    await run((tx) => tx.insert(competenceModels).values(model));
    const certificate = {
      id: newId('competenceCertificate'),
      schoolId: a.school.id,
      studentId: a.student.id,
      schoolYearId: a.year.id,
      classGroupId: a.classGroup.id,
      modelId: model.id,
      levels: { languages: 'basic' },
      decidedOn: '2027-06-12',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(competenceCertificates).values(certificate))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx
          .insert(competenceCertificates)
          .values({ ...certificate, id: newId('competenceCertificate') }),
      ),
    ).toMatch(/competence_certificates_unique/);
    expect(
      await run((tx) =>
        tx
          .update(competenceCertificates)
          .set({ levels: {} })
          .where(eq(competenceCertificates.id, certificate.id)),
      ),
    ).toMatch(/permission denied/);
    const issue = () =>
      run((tx) =>
        tx
          .update(competenceCertificates)
          .set({ issuedAt: new Date(), issuedBy: a.teacher.id })
          .where(eq(competenceCertificates.id, certificate.id)),
      );
    expect(await issue()).toBe('no error');
    expect(await issue()).toMatch(/certificate already issued/);
  });
});
