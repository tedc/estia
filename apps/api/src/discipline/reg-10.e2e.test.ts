import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const DAY = '2026-10-21';
const AWAY = '2026-10-26';

// TASK REG-10: togli lo skip e fallo passare
/**
 * A disciplinary measure is notified to the family (a new notification kind,
 * `disciplinary_measure`, added at the end of NOTIFICATION_KINDS); the days of a suspension show
 * in the roll call as `suspended` (a new presence status, added at the end) and are not absences
 * to justify. Whether those days count for the validity of the year is a school parameter with a
 * «Da verificare» decision in docs/decisions.md.
 */
describe.skipIf(!HAS_TEST_DATABASE)(
  'disciplinary measures for the family and the roll call (REG-10)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let coordinator: Awaited<ReturnType<typeof addMember>>;
    const ids: Record<string, string> = {};

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      coordinator = await addMember(s, 'class_coordinator', 'Prof.ssa Coordinatrice');
      await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: coordinator.userId,
          classGroupId: s.classId,
          subjectId: s.otherSubjectId,
        }),
      );
      ids.measure = await created(
        coordinator.client.post('/disciplinary-measures', {
          studentId: s.studentId,
          body: 'class_council',
          kind: 'suspension',
          decidedOn: DAY,
          startsOn: '2026-10-23',
          endsOn: '2026-10-27',
          days: 3,
          description: 'Comportamento offensivo verso un compagno, reiterato.',
        }),
      );
    });

    afterAll(async () => {
      await h?.close();
    });

    it.skip('notifies the family, never with the description', async () => {
      const notifications = (await s.parent.client.get('/me/notifications')).json();
      expect(notifications).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: 'disciplinary_measure', targetId: ids.measure }),
        ]),
      );
      expect(JSON.stringify(notifications)).not.toContain('offensivo');
    });

    it.skip('shows the suspended student in the roll call, not as an absence to justify', async () => {
      const roll = (
        await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${AWAY}&slot=1`)
      ).json();
      expect(
        roll.students.find((x: { studentId: string }) => x.studentId === s.studentId),
      ).toMatchObject({ status: 'suspended' });
      // No absence is recorded for those days: the register refuses one, with a stable code.
      expect(
        error(
          await s.teacher.client.post('/attendance-events', {
            studentId: s.studentId,
            date: AWAY,
            kind: 'absence',
          }),
        ),
      ).toEqual([422, 'student_suspended']);
      const overview = (await s.parent.client.get(`/students/${s.studentId}/overview`)).json();
      expect(overview.attendance.filter((e: { date: string }) => e.date === AWAY)).toEqual([]);
    });
  },
);
