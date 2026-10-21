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
import { bodyMeetings, collegialBodies, meetingAttendance, meetingMinutes } from './schema';
import { withTenant } from './tenant';

describe.skipIf(!HAS_TEST_DATABASE)('collegial bodies', () => {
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

  it('has a class only for a class council, and freezes attendance with the minutes', async () => {
    const body = {
      id: newId('collegialBody'),
      schoolId: a.school.id,
      schoolYearId: a.year.id,
      kind: 'teachers_board' as const,
      name: 'Collegio dei docenti',
      createdBy: a.teacher.id,
    };
    expect(
      await run((tx) =>
        tx.insert(collegialBodies).values({ ...body, classGroupId: a.classGroup.id }),
      ),
    ).toMatch(/collegial_bodies_class_check/);
    await run((tx) => tx.insert(collegialBodies).values(body));
    const meeting = {
      id: newId('bodyMeeting'),
      schoolId: a.school.id,
      bodyId: body.id,
      scheduledAt: new Date('2026-11-10T15:00:00Z'),
      place: 'Aula magna',
      convenedBy: a.teacher.id,
    };
    await run((tx) => tx.insert(bodyMeetings).values(meeting));
    const attendance = {
      id: newId('meetingAttendance'),
      schoolId: a.school.id,
      meetingId: meeting.id,
      userId: a.teacher.id,
      displayName: 'Docente',
      role: 'teacher' as const,
    };
    await run((tx) => tx.insert(meetingAttendance).values(attendance));
    const mark = (present: boolean) =>
      run((tx) =>
        tx
          .update(meetingAttendance)
          .set({ present })
          .where(eq(meetingAttendance.id, attendance.id)),
      );
    expect(await mark(true)).toBe('no error');
    const minutes = {
      id: newId('meetingMinutes'),
      schoolId: a.school.id,
      meetingId: meeting.id,
      version: 1,
      body: 'Verbale',
      createdBy: a.teacher.id,
    };
    await run((tx) => tx.insert(meetingMinutes).values(minutes));
    await run((tx) =>
      tx
        .update(meetingMinutes)
        .set({ approvedAt: new Date(), approvedBy: a.teacher.id })
        .where(eq(meetingMinutes.id, minutes.id)),
    );
    expect(await mark(false)).toMatch(/minutes already approved/);
    expect(
      await run((tx) =>
        tx.insert(meetingMinutes).values({ ...minutes, id: newId('meetingMinutes'), version: 2 }),
      ),
    ).toMatch(/minutes already approved/);
  });
});
