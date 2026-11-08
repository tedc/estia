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
  consentForms,
  consentPaperAnswers,
  consentRequests,
  consentResponses,
  fieldTrips,
  schools,
  tripCompanionCommitments,
  tripCompanionPaperCommitments,
  tripCompanions,
} from './schema';
import { withTenant } from './tenant';

/**
 * Forms and trips between paper and register (HYB-2): slips signed on paper, the companions'
 * duty of supervision taken in the register or on the sheet. Row-level security, acts that are
 * only cancelled, references within the school.
 */
describe.skipIf(!HAS_TEST_DATABASE)('forms and trips on paper', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));

  /** A form for the seeded student, with a standing answer recorded from paper. */
  const answeredOnPaper = async (school: SeededSchool) => {
    const formId = newId('consentForm');
    await dbs.owner.insert(consentForms).values({
      id: formId,
      schoolId: school.school.id,
      kind: 'authorisation',
      title: 'Uscita al museo',
      body: 'Autorizzo la partecipazione.',
      createdBy: school.teacher.id,
    });
    const requestId = newId('consentRequest');
    await dbs.owner.insert(consentRequests).values({
      id: requestId,
      schoolId: school.school.id,
      formId,
      studentId: school.student.id,
      classGroupId: school.classGroup.id,
    });
    const responseId = newId('consentResponse');
    await dbs.owner.insert(consentResponses).values({
      id: responseId,
      schoolId: school.school.id,
      requestId,
      answer: 'accepted',
      respondedBy: school.teacher.id,
      respondentRole: 'paper',
    });
    return { requestId, responseId };
  };
  const slip = (school: SeededSchool, ids: { requestId: string; responseId: string }) => ({
    id: newId('consentPaperAnswer'),
    schoolId: school.school.id,
    responseId: ids.responseId,
    requestId: ids.requestId,
    signedOn: '2026-11-06',
    signer: 'guardian',
    guardianId: school.teacher.id,
    recordedBy: school.teacher.id,
  });
  const companionOf = async (school: SeededSchool) => {
    const tripId = newId('fieldTrip');
    await dbs.owner.insert(fieldTrips).values({
      id: tripId,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      kind: 'outing',
      title: 'Museo',
      destination: 'Torino',
      startsOn: '2026-11-20',
      endsOn: '2026-11-20',
      organiserId: school.teacher.id,
    });
    const id = newId('tripCompanion');
    await dbs.owner.insert(tripCompanions).values({
      id,
      schoolId: school.school.id,
      tripId,
      teacherId: school.teacher.id,
      addedBy: school.teacher.id,
    });
    return id;
  };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps one standing slip per answer, cancelled and never edited or deleted', async () => {
    const ids = await answeredOnPaper(a);
    const first = slip(a, ids);
    expect(await run((tx) => tx.insert(consentPaperAnswers).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(consentPaperAnswers).values(slip(a, ids)))).toMatch(
      /consent_paper_answers_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(consentPaperAnswers)
          .set({ signedOn: '2026-11-01' })
          .where(eq(consentPaperAnswers.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(consentPaperAnswers)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(consentPaperAnswers.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.delete(consentPaperAnswers).where(eq(consentPaperAnswers.id, first.id))),
    ).toMatch(/permission denied/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(consentPaperAnswers)),
    ).toEqual([]);
  });

  it('says who signed: guardians, or the student of age alone', async () => {
    const ids = await answeredOnPaper(a);
    expect(
      await run((tx) => tx.insert(consentPaperAnswers).values({ ...slip(a, ids), signer: 'self' })),
    ).toMatch(/consent_paper_answers_signer_check/);
    expect(
      await run((tx) =>
        tx.insert(consentPaperAnswers).values({ ...slip(a, ids), secondGuardianId: a.teacher.id }),
      ),
    ).toMatch(/consent_paper_answers_signer_check/);
    expect(
      await run((tx) =>
        tx
          .insert(consentPaperAnswers)
          .values({ ...slip(a, ids), signer: 'self', guardianId: null }),
      ),
    ).toBe('no error');
  });

  it("refuses a slip on another school's answer", async () => {
    const other = await answeredOnPaper(b);
    expect(await run((tx) => tx.insert(consentPaperAnswers).values(slip(a, other)))).toMatch(
      /consent_paper_answers_(response|request)_fk/,
    );
  });

  it('keeps one standing commitment per companion, in the register and on paper', async () => {
    const companionId = await companionOf(a);
    const tap = { id: newId('tripCompanionCommitment'), schoolId: a.school.id, companionId };
    expect(await run((tx) => tx.insert(tripCompanionCommitments).values(tap))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(tripCompanionCommitments)
          .values({ ...tap, id: newId('tripCompanionCommitment') }),
      ),
    ).toMatch(/trip_companion_commitments_standing_unique/);
    expect(
      await run((tx) =>
        tx.delete(tripCompanionCommitments).where(eq(tripCompanionCommitments.id, tap.id)),
      ),
    ).toMatch(/permission denied/);
    const sheet = {
      id: newId('tripCompanionPaperCommitment'),
      schoolId: a.school.id,
      companionId,
      signedOn: '2026-11-08',
      recordedBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(tripCompanionPaperCommitments).values(sheet))).toBe(
      'no error',
    );
    expect(
      await run((tx) =>
        tx
          .insert(tripCompanionPaperCommitments)
          .values({ ...sheet, id: newId('tripCompanionPaperCommitment') }),
      ),
    ).toMatch(/trip_companion_paper_commitments_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(tripCompanionPaperCommitments)
          .set({ signedOn: '2026-11-01' })
          .where(eq(tripCompanionPaperCommitments.id, sheet.id)),
      ),
    ).toMatch(/permission denied/);
    const other = await companionOf(b);
    expect(
      await run((tx) =>
        tx.insert(tripCompanionPaperCommitments).values({
          ...sheet,
          id: newId('tripCompanionPaperCommitment'),
          companionId: other,
        }),
      ),
    ).toMatch(/trip_companion_paper_commitments_companion_fk/);
    expect(
      await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(tripCompanionCommitments)),
    ).toEqual([]);
  });

  it('lets the presidenza choose paper, register or both', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            consentAnswerChannel: 'paper',
            tripCompanionCommitment: 'register',
            tripApprovalNeedsCommitment: false,
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
