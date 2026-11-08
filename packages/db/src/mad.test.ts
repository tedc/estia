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
import { madApplications, madConvocations, madMails, schools } from './schema';
import { withTenant } from './tenant';

/** Messe a disposizione (PERS-10): each school's own, erased in place, never deleted. */
describe.skipIf(!HAS_TEST_DATABASE)('messe a disposizione', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const offer = (school: SeededSchool) => ({
    id: newId('madApplication'),
    schoolId: school.school.id,
    familyName: 'Bianchi',
    givenName: 'Anna',
    taxCode: 'BNCNNA90A41H501X',
    email: 'anna@example.test',
    posts: ['A-12'],
    qualifications: 'Laurea in Lettere',
    declarationText: 'Dichiaro…',
    privacyNoticeText: 'Informativa…',
    uploadKeyHash: 'f'.repeat(64),
    confirmBy: new Date(Date.now() + 3_600_000),
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("keeps each school's offers to itself, never deleted", async () => {
    const o = offer(a);
    expect(await run((tx) => tx.insert(madApplications).values(o))).toBe('no error');
    expect(
      await run((tx) => tx.insert(madApplications).values({ ...offer(a), posts: [] })),
    ).toMatch(/mad_applications_posts_check/);
    expect(
      await run((tx) => tx.insert(madApplications).values({ ...offer(a), familyName: ' ' })),
    ).toMatch(/mad_applications_person_check/);
    expect(
      await run((tx) => tx.delete(madApplications).where(eq(madApplications.id, o.id))),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(madApplications),
    );
    expect(seen).toEqual([]);
  });

  it('erases the person in place, and nothing changes after', async () => {
    const o = offer(a);
    await run((tx) => tx.insert(madApplications).values(o));
    expect(
      await run((tx) =>
        tx.update(madApplications).set({ familyName: 'Rossi' }).where(eq(madApplications.id, o.id)),
      ),
    ).toMatch(/mad personal data/);
    expect(
      await run((tx) =>
        tx
          .update(madApplications)
          .set({ familyName: '', givenName: '', taxCode: '', email: '', erasedAt: new Date() })
          .where(eq(madApplications.id, o.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(madApplications)
          .set({ familyName: 'Bianchi' })
          .where(eq(madApplications.id, o.id)),
      ),
    ).toMatch(/mad application erased/);
  });

  it('lets a convocation and a mail point only at an offer of their own school', async () => {
    const o = offer(b);
    await run(
      (tx) => tx.insert(madApplications).values(o),
      () => b,
    );
    expect(
      await run((tx) =>
        tx.insert(madMails).values({
          id: newId('madMail'),
          schoolId: a.school.id,
          applicationId: o.id,
          kind: 'confirmation',
        }),
      ),
    ).toMatch(/mad_mails_application_fk/);
    expect(
      await run((tx) =>
        tx.insert(madConvocations).values({
          id: newId('madConvocation'),
          schoolId: a.school.id,
          applicationId: o.id,
          post: 'A-12',
          employmentKind: 'short_term',
          weeklyMinutes: 1080,
          startsOn: '2026-11-10',
          endsOn: '2026-12-10',
          respondBy: new Date(),
          convokedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/mad_convocations_application_fk/);
  });

  it('lets the school change its choices about offers', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({ madOpen: true, madRetentionMonths: 24, madOrder: 'family_name' })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx.update(schools).set({ madOrder: 'random' }).where(eq(schools.id, a.school.id)),
      ),
    ).toMatch(/schools_mad_check/);
  });
});
