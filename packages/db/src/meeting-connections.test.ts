import { createHash } from 'node:crypto';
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
  bodyMeetings,
  collegialBodies,
  meetingAttendance,
  meetingConnectionEntries,
  meetingConnectionReports,
} from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('meeting connection evidence', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  let first: Awaited<ReturnType<typeof seedMeeting>>;
  let second: Awaited<ReturnType<typeof seedMeeting>>;
  let foreign: Awaited<ReturnType<typeof seedMeeting>>;
  const run = <T>(work: Parameters<typeof withTenant<T>>[2]) =>
    withTenant(dbs.app.db, a.school.id, work);

  async function seedMeeting(s: SeededSchool) {
    const bodyId = newId('collegialBody');
    const meetingId = newId('bodyMeeting');
    const attendanceId = newId('meetingAttendance');
    await dbs.owner.insert(collegialBodies).values({
      id: bodyId,
      schoolId: s.school.id,
      schoolYearId: s.year.id,
      kind: 'committee',
      name: 'Commissione di prova',
      createdBy: s.teacher.id,
    });
    await dbs.owner.insert(bodyMeetings).values({
      id: meetingId,
      schoolId: s.school.id,
      bodyId,
      scheduledAt: new Date(),
      place: 'Online',
      onlineUrl: 'https://video.example.test/private',
      convenedBy: s.teacher.id,
    });
    await dbs.owner.insert(meetingAttendance).values({
      id: attendanceId,
      schoolId: s.school.id,
      meetingId,
      userId: s.teacher.id,
      displayName: 'Docente',
      role: 'chair',
    });
    return { meetingId, attendanceId };
  }

  function report(s = a, meetingId = first.meetingId) {
    const id = newId('meetingConnectionReport');
    return {
      id,
      schoolId: s.school.id,
      meetingId,
      provider: 'other' as const,
      fileName: 'resoconto.csv',
      sha256: 'a'.repeat(64),
      fingerprint: createHash('sha256').update(id).digest('hex'),
      mapping: {
        headerRow: 1,
        emailColumn: 0,
        nameColumn: null,
        joinedColumn: null,
        leftColumn: null,
        durationColumn: null,
        durationUnit: 'seconds' as const,
      },
      createdBy: s.teacher.id,
    };
  }

  function entry(
    reportId: string,
    overrides: Partial<typeof meetingConnectionEntries.$inferInsert> = {},
  ) {
    return {
      id: newId('meetingConnectionEntry'),
      schoolId: a.school.id,
      reportId,
      meetingId: first.meetingId,
      rowNumber: 2,
      match: 'unmatched' as const,
      duplicate: false,
      ...overrides,
    };
  }

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Connessioni A');
    b = await seedSchool(dbs.owner, 'Connessioni B');
    first = await seedMeeting(a);
    second = await seedMeeting(a);
    foreign = await seedMeeting(b);
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('isolates both evidence tables with forced RLS', async () => {
    const own = report();
    const other = report(b, foreign.meetingId);
    await run((tx) => tx.insert(meetingConnectionReports).values(own));
    await dbs.owner.insert(meetingConnectionReports).values(other);
    await dbs.owner
      .insert(meetingConnectionEntries)
      .values(entry(other.id, { schoolId: b.school.id, meetingId: foreign.meetingId }));
    expect(
      (await run((tx) => tx.select().from(meetingConnectionReports))).map((r) => r.id),
    ).toEqual([own.id]);
    expect(await run((tx) => tx.select().from(meetingConnectionEntries))).toEqual([]);
    expect(
      await databaseErrorOf(
        run((tx) => tx.insert(meetingConnectionReports).values(report(b, foreign.meetingId))),
      ),
    ).toMatch(/row-level security/);
    expect(
      await databaseErrorOf(
        run((tx) =>
          tx
            .insert(meetingConnectionEntries)
            .values(entry(other.id, { schoolId: b.school.id, meetingId: foreign.meetingId })),
        ),
      ),
    ).toMatch(/row-level security/);
  });

  it('refuses report and attendance references from another school or meeting', async () => {
    const r = report();
    await run((tx) => tx.insert(meetingConnectionReports).values(r));
    for (const attendanceId of [second.attendanceId, foreign.attendanceId])
      expect(
        await databaseErrorOf(
          run((tx) =>
            tx
              .insert(meetingConnectionEntries)
              .values(entry(r.id, { attendanceId, match: 'matched' })),
          ),
        ),
      ).toMatch(/foreign key/);
    expect(
      await databaseErrorOf(
        run((tx) =>
          tx.insert(meetingConnectionEntries).values(entry(r.id, { meetingId: second.meetingId })),
        ),
      ),
    ).toMatch(/foreign key/);
    expect(
      await databaseErrorOf(
        run((tx) => tx.insert(meetingConnectionReports).values(report(a, foreign.meetingId))),
      ),
    ).toMatch(/foreign key/);
    await run((tx) =>
      tx
        .insert(meetingConnectionEntries)
        .values(entry(r.id, { attendanceId: first.attendanceId, match: 'matched' })),
    );
  });

  it('enforces row ordinals, times, durations and match consistency', async () => {
    const r = report();
    await run((tx) => tx.insert(meetingConnectionReports).values(r));
    for (const invalid of [
      { rowNumber: 0 },
      { durationSeconds: -1 },
      { match: 'matched' as const },
      { match: 'unmatched' as const, attendanceId: first.attendanceId },
      { firstJoinedAt: '2026-11-09T12:00Z', lastLeftAt: '2026-11-09T11:00Z' },
    ])
      expect(
        await databaseErrorOf(
          run((tx) => tx.insert(meetingConnectionEntries).values(entry(r.id, invalid))),
        ),
      ).toMatch(/check constraint/);
    await run((tx) => tx.insert(meetingConnectionEntries).values(entry(r.id)));
    expect(
      await databaseErrorOf(run((tx) => tx.insert(meetingConnectionEntries).values(entry(r.id)))),
    ).toMatch(/unique constraint/);
  });

  it('makes report content, connection rows and video links immutable', async () => {
    const r = report();
    const e = entry(r.id);
    await run((tx) => tx.insert(meetingConnectionReports).values(r));
    await run((tx) => tx.insert(meetingConnectionEntries).values(e));
    for (const operation of [
      () =>
        run((tx) =>
          tx
            .update(meetingConnectionReports)
            .set({ fileName: 'changed.csv' })
            .where(eq(meetingConnectionReports.id, r.id)),
        ),
      () =>
        run((tx) =>
          tx
            .update(meetingConnectionReports)
            .set({ comparisonSnapshot: [] })
            .where(eq(meetingConnectionReports.id, r.id)),
        ),
      () =>
        run((tx) =>
          tx.delete(meetingConnectionReports).where(eq(meetingConnectionReports.id, r.id)),
        ),
      () =>
        run((tx) =>
          tx
            .update(meetingConnectionEntries)
            .set({ match: 'ambiguous' })
            .where(eq(meetingConnectionEntries.id, e.id)),
        ),
      () =>
        run((tx) =>
          tx.delete(meetingConnectionEntries).where(eq(meetingConnectionEntries.id, e.id)),
        ),
      () =>
        run((tx) =>
          tx
            .update(bodyMeetings)
            .set({ onlineUrl: 'https://changed.example.test' })
            .where(eq(bodyMeetings.id, first.meetingId)),
        ),
    ])
      expect(await databaseErrorOf(operation())).toMatch(/permission denied/);
  });

  it('persists only attendance ids and frozen connection states in the report snapshot', async () => {
    const r = report();
    const snapshot = [{ attendanceId: first.attendanceId, connection: 'ambiguous' as const }];
    await run((tx) =>
      tx.insert(meetingConnectionReports).values({ ...r, comparisonSnapshot: snapshot }),
    );
    const [saved] = await run((tx) =>
      tx.select().from(meetingConnectionReports).where(eq(meetingConnectionReports.id, r.id)),
    );
    expect(saved?.comparisonSnapshot).toEqual(snapshot);
  });

  it('cancels once with a reason, keeps history and allows a new active import', async () => {
    const r = report();
    await run((tx) => tx.insert(meetingConnectionReports).values(r));
    const cancel = (reason: string) =>
      run((tx) =>
        tx
          .update(meetingConnectionReports)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: reason })
          .where(eq(meetingConnectionReports.id, r.id)),
      );
    expect(await databaseErrorOf(cancel(' '))).toMatch(/requires author and reason/);
    expect(
      await databaseErrorOf(
        run((tx) =>
          tx
            .insert(meetingConnectionReports)
            .values({ ...r, id: newId('meetingConnectionReport') }),
        ),
      ),
    ).toMatch(/unique constraint/);
    await cancel('Resoconto di un’altra seduta');
    expect(await databaseErrorOf(cancel('Di nuovo'))).toMatch(/already cancelled/);
    expect(
      await databaseErrorOf(
        run((tx) =>
          tx
            .update(meetingConnectionReports)
            .set({ cancelledAt: null, cancelledBy: null, cancellationReason: null })
            .where(eq(meetingConnectionReports.id, r.id)),
        ),
      ),
    ).toMatch(/already cancelled/);
    await run((tx) =>
      tx.insert(meetingConnectionReports).values({ ...r, id: newId('meetingConnectionReport') }),
    );
    expect(
      (
        await run((tx) =>
          tx.select().from(meetingConnectionReports).where(eq(meetingConnectionReports.id, r.id)),
        )
      )[0]?.cancelledAt,
    ).not.toBeNull();
  });
});
