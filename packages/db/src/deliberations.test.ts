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
  agendaItems,
  bodyMeetings,
  collegialBodies,
  deliberationLinks,
  deliberations,
  schools,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('deliberations', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const bodyId = newId('collegialBody');
  const meetingId = newId('bodyMeeting');
  const itemId = newId('agendaItem');
  const deliberation = () => ({
    id: newId('deliberation'),
    schoolId: a.school.id,
    bodyId,
    schoolYearId: a.year.id,
    meetingId,
    agendaItemId: itemId,
    number: 1,
    title: 'Libri di testo',
    text: 'Il collegio adotta i libri di testo.',
    membersCount: 10,
    presentCount: 6,
    votesFor: 4,
    votesAgainst: 1,
    abstentions: 1,
    outcome: 'approved' as const,
    recordedBy: a.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await run(async (tx) => {
      await tx.insert(collegialBodies).values({
        id: bodyId,
        schoolId: a.school.id,
        schoolYearId: a.year.id,
        kind: 'teachers_board',
        name: 'Collegio dei docenti',
        createdBy: a.teacher.id,
      });
      await tx.insert(bodyMeetings).values({
        id: meetingId,
        schoolId: a.school.id,
        bodyId,
        scheduledAt: new Date('2027-05-15T15:00:00Z'),
        place: 'Aula magna',
        convenedBy: a.teacher.id,
      });
      await tx
        .insert(agendaItems)
        .values({ id: itemId, schoolId: a.school.id, meetingId, position: 1, title: 'Libri' });
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('wants coherent votes and outcome, and one number per body', async () => {
    expect(
      await run((tx) => tx.insert(deliberations).values({ ...deliberation(), votesFor: 6 })),
    ).toMatch(/deliberations_votes_check/);
    expect(
      await run((tx) =>
        tx.insert(deliberations).values({ ...deliberation(), outcome: 'rejected' }),
      ),
    ).toMatch(/deliberations_outcome_check/);
    // A tie is approved only by the chair's vote.
    const tie = { ...deliberation(), votesFor: 2, votesAgainst: 2, abstentions: 0 };
    expect(await run((tx) => tx.insert(deliberations).values(tie))).toMatch(
      /deliberations_outcome_check/,
    );
    expect(
      await run((tx) =>
        tx.insert(deliberations).values({ ...tie, chairVote: 'for', decidedByChair: true }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.insert(deliberations).values({ ...deliberation(), number: 1 })),
    ).toMatch(/deliberations_number_unique/);
    // Blank and invalid ballots only in a secret vote, and counted among the voters.
    expect(
      await run((tx) =>
        tx.insert(deliberations).values({ ...deliberation(), abstentions: 0, blankBallots: 1 }),
      ),
    ).toMatch(/deliberations_outcome_check/);
    const secret = { ...deliberation(), voting: 'secret' as const, number: 10 };
    expect(
      await run((tx) =>
        tx.insert(deliberations).values({ ...secret, blankBallots: 1, invalidBallots: 1 }),
      ),
    ).toMatch(/deliberations_votes_check/);
    // No chair's vote in a secret vote: a tie is only rejected.
    expect(
      await run((tx) =>
        tx.insert(deliberations).values({
          ...tie,
          ...secret,
          votesFor: 2,
          votesAgainst: 2,
          chairVote: 'for',
          decidedByChair: true,
        }),
      ),
    ).toMatch(/deliberations_outcome_check/);
    expect(
      await run((tx) =>
        tx
          .insert(deliberations)
          .values({ ...secret, votesFor: 2, votesAgainst: 2, abstentions: 0, outcome: 'approved' }),
      ),
    ).toMatch(/deliberations_outcome_check/);
    // Blank ballots may count against by the school's rule: a rejection with more for is coherent.
    expect(
      await run((tx) =>
        tx
          .insert(deliberations)
          .values({ ...secret, abstentions: 0, blankBallots: 1, outcome: 'rejected' }),
      ),
    ).toBe('no error');
    expect(
      await run((tx) => tx.insert(deliberations).values({ ...deliberation(), number: 2 })),
    ).toBe('no error');
  });

  it('is never changed nor deleted, only annulled with a reason', async () => {
    const row = { ...deliberation(), number: 3 };
    await run((tx) => tx.insert(deliberations).values(row));
    expect(
      await run((tx) =>
        tx.update(deliberations).set({ votesFor: 5 }).where(eq(deliberations.id, row.id)),
      ),
    ).toMatch(/permission denied/);
    expect(await run((tx) => tx.delete(deliberations).where(eq(deliberations.id, row.id)))).toMatch(
      /permission denied/,
    );
    expect(
      await run((tx) =>
        tx
          .update(deliberations)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id })
          .where(eq(deliberations.id, row.id)),
      ),
    ).toMatch(/cancellation requires author and reason/);
    const link = {
      id: newId('deliberationLink'),
      schoolId: a.school.id,
      deliberationId: row.id,
      kind: 'assessment_limits' as const,
      targetId: a.school.id,
      createdBy: a.teacher.id,
    };
    expect(await run((tx) => tx.insert(deliberationLinks).values(link))).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(deliberationLinks)
          .set({ targetId: 'x' })
          .where(eq(deliberationLinks.id, link.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.update(schools).set({ maxAssessmentsPerDay: 3 }).where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });

  it("stays in its school: no link to another school's deliberation, none seen", async () => {
    const row = { ...deliberation(), number: 4 };
    await run((tx) => tx.insert(deliberations).values(row));
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx.insert(deliberationLinks).values({
            id: newId('deliberationLink'),
            schoolId: b.school.id,
            deliberationId: row.id,
            kind: 'assessment_limits',
            targetId: b.school.id,
            createdBy: b.teacher.id,
          }),
        ),
      ),
    ).toMatch(/deliberation_links_deliberation_fk/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) => tx.select().from(deliberations));
    expect(seen).toHaveLength(0);
  });
});
