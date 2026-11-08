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
  meetingMinutes,
  meetingMinutesPaperSignatures,
  meetingMinutesSignatures,
  periods,
  schools,
  scrutinies,
  scrutinyBoardPaperSignatures,
  scrutinyBoardSignatures,
  scrutinyMinutes,
  scrutinyMinutesPaperSignatures,
  scrutinyMinutesSignatures,
} from './schema';
import { withTenant } from './tenant';

/** Collegial acts between paper and register (HYB-7): signatures and paper records. */
describe.skipIf(!HAS_TEST_DATABASE)('collegial signatures', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));

  const minutesOf = async (school: SeededSchool) => {
    const bodyId = newId('collegialBody');
    await dbs.owner.insert(collegialBodies).values({
      id: bodyId,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      kind: 'teachers_board',
      name: 'Collegio dei docenti',
      createdBy: school.teacher.id,
    });
    const meetingId = newId('bodyMeeting');
    await dbs.owner.insert(bodyMeetings).values({
      id: meetingId,
      schoolId: school.school.id,
      bodyId,
      scheduledAt: new Date('2026-11-10T15:00:00Z'),
      place: 'Aula magna',
      convenedBy: school.teacher.id,
    });
    const attendanceId = newId('meetingAttendance');
    await dbs.owner.insert(meetingAttendance).values({
      id: attendanceId,
      schoolId: school.school.id,
      meetingId,
      userId: school.teacher.id,
      displayName: 'Docente',
      role: 'teacher',
    });
    const minutesId = newId('meetingMinutes');
    await dbs.owner.insert(meetingMinutes).values({
      id: minutesId,
      schoolId: school.school.id,
      meetingId,
      version: 1,
      body: 'Verbale della riunione.',
      createdBy: school.teacher.id,
    });
    return { meetingId, attendanceId, minutesId };
  };

  const scrutinyOf = async (school: SeededSchool) => {
    const periodId = newId('period');
    await dbs.owner.insert(periods).values({
      id: periodId,
      schoolId: school.school.id,
      schoolYearId: school.year.id,
      kind: 'semester',
      ordinal: 2,
      name: 'Secondo quadrimestre',
      startsOn: '2027-02-01',
      endsOn: '2027-06-10',
    });
    const scrutinyId = newId('scrutiny');
    await dbs.owner.insert(scrutinies).values({
      id: scrutinyId,
      schoolId: school.school.id,
      periodId,
      classGroupId: school.classGroup.id,
      isFinal: true,
      openedBy: school.teacher.id,
    });
    const minutesId = newId('scrutinyMinutes');
    await dbs.owner.insert(scrutinyMinutes).values({
      id: minutesId,
      schoolId: school.school.id,
      scrutinyId,
      version: 1,
      body: 'Verbale dello scrutinio.',
      createdBy: school.teacher.id,
    });
    return { scrutinyId, minutesId };
  };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('signs the minutes once per role and person, never rewritten nor deleted', async () => {
    const { minutesId } = await minutesOf(a);
    const signature = (role: string, userId = a.teacher.id) => ({
      id: newId('meetingMinutesSignature'),
      schoolId: a.school.id,
      minutesId,
      userId,
      role,
    });
    const first = signature('chair');
    expect(await run((tx) => tx.insert(meetingMinutesSignatures).values(first))).toBe('no error');
    expect(
      await run((tx) => tx.insert(meetingMinutesSignatures).values(signature('secretary'))),
    ).toMatch(/meeting_minutes_signatures_user_unique/);
    expect(
      await run((tx) =>
        tx.insert(meetingMinutesSignatures).values(signature('teacher', b.teacher.id)),
      ),
    ).toMatch(/meeting_minutes_signatures_role_check|violates/);
    expect(
      await run((tx) =>
        tx
          .update(meetingMinutesSignatures)
          .set({ role: 'secretary' })
          .where(eq(meetingMinutesSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx.delete(meetingMinutesSignatures).where(eq(meetingMinutesSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(meetingMinutesSignatures),
    );
    expect(seen).toEqual([]);
  });

  it('keeps one standing paper record of the minutes, cancelled and never deleted', async () => {
    const { minutesId } = await minutesOf(a);
    const record = () => ({
      id: newId('meetingMinutesPaperSignature'),
      schoolId: a.school.id,
      minutesId,
      signedOn: '2026-11-10',
      recordedBy: a.teacher.id,
    });
    const first = record();
    expect(await run((tx) => tx.insert(meetingMinutesPaperSignatures).values(first))).toBe(
      'no error',
    );
    expect(await run((tx) => tx.insert(meetingMinutesPaperSignatures).values(record()))).toMatch(
      /meeting_minutes_paper_signatures_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(meetingMinutesPaperSignatures)
          .set({ signedOn: '2026-11-11' })
          .where(eq(meetingMinutesPaperSignatures.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(meetingMinutesPaperSignatures)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(meetingMinutesPaperSignatures.id, first.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.insert(meetingMinutesPaperSignatures).values(record()))).toBe(
      'no error',
    );
  });

  it("refuses a signature on another school's minutes, scrutinio or tabellone", async () => {
    const other = await minutesOf(b);
    const scrutiny = await scrutinyOf(b);
    expect(
      await run((tx) =>
        tx.insert(meetingMinutesSignatures).values({
          id: newId('meetingMinutesSignature'),
          schoolId: a.school.id,
          minutesId: other.minutesId,
          userId: a.teacher.id,
          role: 'chair',
        }),
      ),
    ).toMatch(/meeting_minutes_signatures_minutes_fk/);
    expect(
      await run((tx) =>
        tx.insert(scrutinyMinutesPaperSignatures).values({
          id: newId('scrutinyMinutesPaperSignature'),
          schoolId: a.school.id,
          minutesId: scrutiny.minutesId,
          signedOn: '2026-11-10',
          recordedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/scrutiny_minutes_paper_signatures_minutes_fk/);
    expect(
      await run((tx) =>
        tx.insert(scrutinyBoardSignatures).values({
          id: newId('scrutinyBoardSignature'),
          schoolId: a.school.id,
          scrutinyId: scrutiny.scrutinyId,
          userId: a.teacher.id,
          role: 'teacher',
        }),
      ),
    ).toMatch(/scrutiny_board_signatures_scrutiny_fk/);
  });

  it('signs the scrutinio and its tabellone, one signature per person', async () => {
    const { scrutinyId, minutesId } = await scrutinyOf(a);
    expect(
      await run((tx) =>
        tx.insert(scrutinyMinutesSignatures).values({
          id: newId('scrutinyMinutesSignature'),
          schoolId: a.school.id,
          minutesId,
          userId: a.teacher.id,
          role: 'secretary',
        }),
      ),
    ).toBe('no error');
    const board = () => ({
      id: newId('scrutinyBoardSignature'),
      schoolId: a.school.id,
      scrutinyId,
      userId: a.teacher.id,
      role: 'teacher',
    });
    expect(await run((tx) => tx.insert(scrutinyBoardSignatures).values(board()))).toBe('no error');
    expect(await run((tx) => tx.insert(scrutinyBoardSignatures).values(board()))).toMatch(
      /scrutiny_board_signatures_user_unique/,
    );
    const paper = () => ({
      id: newId('scrutinyBoardPaperSignature'),
      schoolId: a.school.id,
      scrutinyId,
      signedOn: '2027-06-12',
      recordedBy: a.teacher.id,
    });
    expect(await run((tx) => tx.insert(scrutinyBoardPaperSignatures).values(paper()))).toBe(
      'no error',
    );
    expect(await run((tx) => tx.insert(scrutinyBoardPaperSignatures).values(paper()))).toMatch(
      /scrutiny_board_paper_signatures_standing_unique/,
    );
  });

  it('records how an attendance was taken, and lets the presidenza choose the forms', async () => {
    const { attendanceId } = await minutesOf(a);
    // The minutes of minutesOf are not approved yet: the attendance is open.
    expect(
      await run((tx) =>
        tx
          .update(meetingAttendance)
          .set({ present: true, source: 'sheet', recordedBy: a.teacher.id, recordedAt: new Date() })
          .where(eq(meetingAttendance.id, attendanceId)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            bodyAttendanceChannel: 'paper',
            bodyMinutesChannel: 'register',
            scrutinyBoardChannel: 'both',
            scrutinyBoardTeachersSign: false,
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
