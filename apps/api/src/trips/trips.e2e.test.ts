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

const DAY = '2026-11-05';

/** A field trip with participants, companions, authorisations, approval and its effects. */
describe.skipIf(!HAS_TEST_DATABASE)('field trips, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // A classmate whose family never answers the authorisation: stays at school.
    ids.classmate = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Bruni',
        birthDate: '2010-06-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.classmate,
        classGroupId: s.classId,
        startsOn: '2026-09-15',
      }),
    );
    // A student of another class: not the organiser's to add.
    ids.outsider = await created(
      s.secretary.post('/students', {
        givenName: 'Sara',
        familyName: 'Monti',
        birthDate: '2009-02-01',
      }),
    );
    await created(
      s.secretary.post('/enrollments', {
        studentId: ids.outsider,
        classGroupId: s.otherClassId,
        startsOn: '2026-09-15',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is proposed by a teacher of the class, with its students as participants', async () => {
    const trip = {
      schoolYearId: s.yearId,
      kind: 'outing',
      title: 'Visita agli Uffizi',
      destination: 'Firenze, Galleria degli Uffizi',
      startsOn: DAY,
      endsOn: DAY,
      classGroupIds: [s.classId],
    };
    expect(error(await s.otherTeacher.client.post('/field-trips', trip))).toEqual([
      403,
      'not_your_class',
    ]);
    expect(
      error(
        await s.teacher.client.post('/field-trips', {
          ...trip,
          endsOn: '2026-11-06',
          fromSlot: 1,
          toSlot: 2,
        }),
      ),
    ).toEqual([400, 'slots_invalid']);
    ids.trip = await created(s.teacher.client.post('/field-trips', trip));
    const detail = (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();
    expect(detail.participants.map((p: { studentId: string }) => p.studentId).sort()).toEqual(
      [s.studentId, ids.classmate].sort(),
    );
    expect(
      error(
        await s.teacher.client.post(`/field-trips/${ids.trip}/participants`, {
          studentId: ids.outsider,
        }),
      ),
    ).toEqual([422, 'student_not_in_trip_classes']);
    expect(detail.requiredCompanions).toBe(0);
  });

  it('is approved only with authorised participants and enough companions', async () => {
    expect(error(await s.secretary.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'no_authorised_participants',
    ]);
    await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/authorisation`, {
        body: 'Autorizzo mio figlio a partecipare alla visita agli Uffizi.',
        deadline: '2099-01-01',
      }),
    );
    const [request] = (await s.parent.client.get('/me/consent-requests')).json();
    // Two participants, one authorised: enough to approve, one companion still needed.
    await created(
      s.parent.client.post(`/consent-requests/${request.requestId}/answer`, { answer: 'accepted' }),
    );
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'not_enough_companions',
    ]);
    const companion = await created(
      s.teacher.client.post(`/field-trips/${ids.trip}/companions`, { teacherId: s.teacher.userId }),
    );
    // The companion takes on the duty of supervision first, as the school asks by default (HYB-2).
    expect(error(await principal.client.post(`/field-trips/${ids.trip}/approve`, {}))).toEqual([
      422,
      'companion_commitment_missing',
    ]);
    await created(s.teacher.client.post(`/trip-companions/${companion}/commitment`, {}));
    await created(principal.client.post(`/field-trips/${ids.trip}/approve`, {}));
    expect(
      error(
        await s.teacher.client.post(`/field-trips/${ids.trip}/participants`, {
          studentId: s.studentId,
        }),
      ),
    ).toEqual([422, 'trip_approved']);
  });

  it('moves the participants out of class, present, and takes the hours off the cockpit', async () => {
    const roll = (
      await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${DAY}&slot=3`)
    ).json();
    const of = (id: string) => roll.students.find((x: { studentId: string }) => x.studentId === id);
    expect(of(s.studentId)).toMatchObject({ status: 'out_of_class', activity: 'field_trip' });
    // Without an authorisation the classmate stays at school: in class, absences recorded.
    expect(of(ids.classmate as string).status).not.toBe('out_of_class');
    await created(
      s.teacher.client.post('/attendance-events', {
        studentId: ids.classmate,
        date: DAY,
        kind: 'hourly_absence',
        slot: 3,
        minutes: 60,
      }),
    );
    expect(
      error(
        await s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date: DAY,
          kind: 'hourly_absence',
          slot: 3,
          minutes: 60,
        }),
      ),
    ).toEqual([422, 'student_out_of_class']);
    // The classmate stays at school: the class is not away as a whole (TRIP-3).
    const today = (await s.teacher.client.get(`/me/today?date=${DAY}`)).json();
    expect(today.unsignedHours).toEqual([]);
    expect(today.classesWithoutLessons).toEqual([]);
  });

  it('keeps the lesson for who stays, and the companion away from the other classes (TRIP-3)', async () => {
    const vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    const post = async (teacherId: string, classGroupId: string, subjectId: string) =>
      created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId,
          classGroupId,
          subjectId,
        }),
      );
    const hour = (teachingId: string, slot: number) =>
      created(
        s.secretary.post('/timetable-entries', {
          teachingId,
          weekday: 4,
          slot,
          validFrom: '2026-09-01',
        }),
      );
    await hour(teachings[0].id, 3);
    await hour(await post(s.otherTeacher.userId, s.classId, s.otherSubjectId), 4);
    await hour(await post(s.teacher.userId, s.otherClassId, s.otherSubjectId), 5);
    await hour(await post(s.otherTeacher.userId, s.otherClassId, s.subjectId), 6);
    await created(
      s.secretary.post('/staff-absences', {
        userId: s.otherTeacher.userId,
        kind: 'leave',
        startsOn: DAY,
        endsOn: DAY,
        fromSlot: 6,
        toSlot: 6,
      }),
    );

    // (1) Who does not accompany still signs the hour of the class, half of it at school.
    const other = (await s.otherTeacher.client.get(`/me/today?date=${DAY}`)).json();
    expect(other.unsignedHours).toMatchObject([{ className: '4ª B', slot: 4 }]);
    // The companion is away: nothing of theirs to sign that day.
    expect((await s.teacher.client.get(`/me/today?date=${DAY}`)).json().unsignedHours).toEqual([]);

    // (2) The companion's hours are uncovered, in the class and in the other one, and the
    // companion is not free for someone else's hour.
    const dashboard = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    // By hour here: the dashboard puts first the hours nobody can take (SUB-3).
    const uncovered = [...dashboard.uncovered]
      .sort((a: { slot: number }, b: { slot: number }) => a.slot - b.slot)
      .map((u: { className: string; slot: number; absentTeacherName: string }) => [
        u.className,
        u.slot,
        u.absentTeacherName,
      ]);
    expect(uncovered).toEqual([
      ['4ª B', 3, 'Prof. Rossi'],
      ['5ª A', 5, 'Prof. Rossi'],
      ['5ª A', 6, 'Prof. Bianchi'],
    ]);
    const sixth = dashboard.uncovered.find((u: { slot: number }) => u.slot === 6);
    expect(sixth.candidates.map((c: { displayName: string }) => c.displayName)).not.toContain(
      'Prof. Rossi',
    );

    // A school that counts the class away from half of it: the class's hours leave the lists.
    expect(
      error(await s.teacher.client.post('/school/trip-settings', { classAwayPercent: 50 })),
    ).toEqual([403, 'role_required']);
    await created(principal.client.post('/school/trip-settings', { classAwayPercent: 50 }));
    expect((await s.otherTeacher.client.get(`/me/today?date=${DAY}`)).json().unsignedHours).toEqual(
      [],
    );
    const after = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(after.uncovered.map((u: { slot: number }) => u.slot).sort()).toEqual([5, 6]);
    await created(principal.client.post('/school/trip-settings', { classAwayPercent: 100 }));
  });

  it('is listed for the families of the class', async () => {
    const list = (await s.parent.client.get(`/classes/${s.classId}/field-trips`)).json();
    expect(list).toMatchObject([{ id: ids.trip, title: 'Visita agli Uffizi' }]);
    expect(error(await s.parent.client.get(`/field-trips/${ids.trip}`))).toEqual([
      403,
      'not_your_trip',
    ]);
  });

  it('records the hours of a companion outside the timetable, per teacher and trip', async () => {
    const detail = (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();
    const [companion] = detail.companions;
    const hours = { date: DAY, minutes: 180, note: 'Rientro alle 20' };
    expect(
      error(await s.otherTeacher.client.post(`/trip-companions/${companion.id}/hours`, hours)),
    ).toEqual([403, 'not_your_hours']);
    expect(
      error(
        await s.teacher.client.post(`/trip-companions/${companion.id}/hours`, {
          ...hours,
          date: '2026-12-01',
        }),
      ),
    ).toEqual([400, 'date_outside_trip']);
    await created(s.teacher.client.post(`/trip-companions/${companion.id}/hours`, hours));
    const summary = (await principal.client.get(`/field-trips/${ids.trip}/companion-hours`)).json();
    expect(summary.companions).toMatchObject([
      { teacherId: s.teacher.userId, totalMinutes: 180, entries: [{ date: DAY, minutes: 180 }] },
    ]);
    expect(error(await s.parent.client.get(`/field-trips/${ids.trip}/companion-hours`))).toEqual([
      403,
      'not_your_trip',
    ]);
  });

  // TEST-1: who must be refused.
  it('refuses participants, companions and cancelling to a teacher with no part, the list to another family', async () => {
    const outsider = await addMember(s, 'teacher', 'Prof. Estraneo');
    const stranger = await addMember(s, 'guardian', 'Genitore Estraneo');
    const detail = (await s.teacher.client.get(`/field-trips/${ids.trip}`)).json();
    const [participant] = detail.participants;
    expect(
      error(
        await outsider.client.post(`/trip-participants/${participant.id}/cancel`, {
          reason: 'Non partecipa',
        }),
      ),
    ).toEqual([403, 'not_your_trip']);
    expect(
      error(
        await outsider.client.post(`/field-trips/${ids.trip}/companions`, {
          teacherId: outsider.userId,
        }),
      ),
    ).toEqual([403, 'not_your_trip']);
    expect(
      error(await outsider.client.post(`/field-trips/${ids.trip}/cancel`, { reason: 'Maltempo' })),
    ).toEqual([403, 'not_your_trip']);
    expect(error(await stranger.client.get(`/classes/${s.classId}/field-trips`))).toEqual([
      403,
      'not_your_class',
    ]);
  });
});
