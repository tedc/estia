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
import { consentForms, consentRequests, consentResponses } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('forms and consents', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing answer, never edited, withdrawn by cancellation', async () => {
    const form = {
      id: newId('consentForm'),
      schoolId: a.school.id,
      kind: 'photo_release' as const,
      title: 'Liberatoria foto',
      body: 'Autorizzo la pubblicazione di foto di gruppo.',
      createdBy: a.teacher.id,
    };
    const request = {
      id: newId('consentRequest'),
      schoolId: a.school.id,
      formId: form.id,
      studentId: a.student.id,
    };
    await run((tx) => tx.insert(consentForms).values(form));
    await run((tx) => tx.insert(consentRequests).values(request));
    const answer = (value: 'accepted' | 'refused') => ({
      id: newId('consentResponse'),
      schoolId: a.school.id,
      requestId: request.id,
      answer: value,
      respondedBy: a.teacher.id,
      respondentRole: 'guardian',
    });
    const first = answer('accepted');
    expect(await run((tx) => tx.insert(consentResponses).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(consentResponses).values(answer('refused')))).toMatch(
      /consent_responses_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(consentResponses)
          .set({ answer: 'refused' })
          .where(eq(consentResponses.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    await run((tx) =>
      tx
        .update(consentResponses)
        .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'revoca' })
        .where(eq(consentResponses.id, first.id)),
    );
    expect(await run((tx) => tx.insert(consentResponses).values(answer('refused')))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx
          .insert(consentRequests)
          .values({ ...request, id: newId('consentRequest'), studentId: b.student.id }),
      ),
    ).toMatch(/foreign key/);
  });
});
