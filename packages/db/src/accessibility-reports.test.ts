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
import { accessibilityReports, schools } from './schema';
import { withTenant } from './tenant';

/** Reports of accessibility barriers (A11Y-16): kept, answered once, never deleted. */
describe.skipIf(!HAS_TEST_DATABASE)('accessibility reports', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const report = () => ({
    id: newId('accessibilityReport'),
    schoolId: a.school.id,
    body: 'Il pulsante «Accedi» non si raggiunge con il Tab.',
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps a report, answered once and never deleted nor rewritten', async () => {
    const first = report();
    expect(await run((tx) => tx.insert(accessibilityReports).values(first))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(accessibilityReports)
          .set({ body: 'Altro' })
          .where(eq(accessibilityReports.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(accessibilityReports)
          .set({ answer: 'Grazie', answeredAt: new Date() })
          .where(eq(accessibilityReports.id, first.id)),
      ),
    ).toMatch(/accessibility_reports_answer_check/);
    const answer = {
      answer: 'Corretto il 2 dicembre.',
      answeredAt: new Date(),
      answeredBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx.update(accessibilityReports).set(answer).where(eq(accessibilityReports.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(accessibilityReports)
          .set({ ...answer, answer: 'Un’altra risposta' })
          .where(eq(accessibilityReports.id, first.id)),
      ),
    ).toMatch(/accessibility_report_already_answered/);
    expect(
      await run((tx) =>
        tx.delete(accessibilityReports).where(eq(accessibilityReports.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.insert(accessibilityReports).values({ ...report(), body: '' })),
    ).toMatch(/accessibility_reports_body_check/);
  });

  it("keeps each school's reports to itself", async () => {
    expect(await run((tx) => tx.insert(accessibilityReports).values(report()))).toBe('no error');
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(accessibilityReports)),
    ).toEqual([]);
    expect(await dbs.app.db.select().from(accessibilityReports)).toEqual([]);
    expect(
      await run(
        (tx) => tx.insert(accessibilityReports).values(report()),
        () => b,
      ),
    ).toMatch(/row-level security/);
  });

  it('keeps who recorded a report that came by email, and never rewrites how it came', async () => {
    const recorded = {
      ...report(),
      receivedVia: 'email',
      receivedAt: new Date('2026-11-10T12:00:00Z'),
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(accessibilityReports).values(recorded))).toBe('no error');
    // Outside the register without who recorded it, or from the form with a recorder: refused.
    expect(
      await run((tx) =>
        tx.insert(accessibilityReports).values({ ...report(), receivedVia: 'paper' }),
      ),
    ).toMatch(/accessibility_reports_received_check/);
    expect(
      await run((tx) =>
        tx.insert(accessibilityReports).values({ ...report(), recordedBy: a.teacher.id }),
      ),
    ).toMatch(/accessibility_reports_received_check/);
    expect(
      await run((tx) =>
        tx
          .update(accessibilityReports)
          .set({ receivedAt: new Date() })
          .where(eq(accessibilityReports.id, recorded.id)),
      ),
    ).toMatch(/permission denied/);
  });

  it("lets the app set the school's statement and contact", async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            accessibilityStatementUrl: 'https://form.agid.gov.it/view/esempio',
            accessibilityContactEmail: 'accessibilita@scuola.example.it',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
