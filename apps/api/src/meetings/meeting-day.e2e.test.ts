import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// A day still ahead, inside the test school year: a meeting day in the past is refused.
const DAY = '2027-03-04';

/** Colloqui generali: an afternoon with every teacher of the class, one booking per teacher. */
describe.skipIf(!HAS_TEST_DATABASE)('general meeting afternoon', () => {
  let h: Harness;
  let s: SchoolFixture;
  const day = {
    date: DAY,
    from: '15:00',
    to: '16:00',
    blockMinutes: 15,
    location: 'Palestra',
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('gives every teacher of the class the same blocks, organised by the office', async () => {
    expect(error(await s.teacher.client.post('/meeting-days', day))).toEqual([
      403,
      expect.any(String),
    ]);
    const result = (
      await s.secretary.post('/meeting-days', { ...day, classGroupIds: [s.classId] })
    ).json();
    expect(result.ids).toHaveLength(8);
  });

  it('lets a family book a block with each teacher', async () => {
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    const of = (teacherId: string) =>
      slots.filter((x: { teacherId: string }) => x.teacherId === teacherId);
    expect(of(s.teacher.userId)).toHaveLength(4);
    expect(of(s.otherTeacher.userId)).toHaveLength(4);
    const book = (slotId: string) =>
      s.parent.client.post('/meeting-bookings', { slotId, studentId: s.studentId });
    await created(book(of(s.teacher.userId)[0].id));
    await created(book(of(s.otherTeacher.userId)[1].id));
  });

  // TASK MEE-2: one booking per teacher per family on a general meeting day. It needs to know
  // which slots belong to the general day (a column or a table: a migration).
  it.skip('refuses a second block with the same teacher on the general day', async () => {
    const slots = (
      await s.parent.client.get(`/students/${s.studentId}/meeting-slots?from=${DAY}&to=${DAY}`)
    ).json();
    const mine = slots.filter((x: { teacherId: string }) => x.teacherId === s.teacher.userId);
    expect(
      error(
        await s.parent.client.post('/meeting-bookings', {
          slotId: mine[2].id,
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'teacher_already_booked']);
  });
});
