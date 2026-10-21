import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

/** The codice fiscale of a student, added then corrected by the office, both on record. */
describe.skipIf(!HAS_TEST_DATABASE)('student codice fiscale, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let dsga: { userId: string; client: Client };
  const notice = () => ({
    recipients: { kind: 'student', studentId: s.studentId },
    purpose: 'contribution',
    description: 'Contributo volontario',
    amountCents: 2000,
    dueOn: '2099-06-30',
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    dsga = await addMember(s, 'dsga', 'DSGA Ferri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is added by the office, then pagoPA can name the debtor', async () => {
    expect(error(await dsga.client.post('/payment-notices', notice()))).toEqual([
      422,
      'debtor_tax_code_missing',
    ]);
    const set = (client: Client, taxCode: string) =>
      client.post(`/students/${s.studentId}/tax-code`, {
        taxCode,
        reason: 'Consegnato dalla famiglia',
      });
    expect(error(await set(s.teacher.client, 'VRDGLI10C54H501X'))).toEqual([403, 'role_required']);
    expect(error(await set(s.secretary, 'NONVALIDO'))).toEqual([400, 'validation_failed']);
    await created(set(s.secretary, 'VRDGLI10C54H501X'));
    expect((await dsga.client.post('/payment-notices', notice())).statusCode).toBe(201);
  });

  it('is corrected with the old value and the reason on record', async () => {
    await created(
      s.secretary.post(`/students/${s.studentId}/tax-code`, {
        taxCode: 'VRDGLI10C54H501Y',
        reason: 'Errore di battitura',
      }),
    );
    const [row] = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'student.tax_code_correct'), eq(auditLog.targetId, s.studentId)),
      );
    expect(row?.details).toMatchObject({
      previous: 'VRDGLI10C54H501X',
      reason: 'Errore di battitura',
    });
  });
});
