import {
  hourBankEntries,
  pctoActivities,
  staffAvailability,
  substitutions,
  teachings,
} from '@registro/db';
import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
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

/**
 * COMP-4: the report of an appointment proposed from what the register knows, of the kinds the
 * line pays (the school's choice line by line), in whole hours by the school's rounding.
 */
describe.skipIf(!HAS_TEST_DATABASE)('suggested report of an appointment, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let fundId: string;
  let courseAppointment: string;
  let coverAppointment: string;
  let courseLine: string;

  const line = async (title: string, reportSources?: string[]) =>
    created(
      dsga.client.post(`/compensation/funds/${fundId}/lines`, {
        title,
        basis: 'hourly',
        hours: 20,
        hourlyRateCents: 5000,
        ...(reportSources ? { reportSources } : {}),
      }),
    );

  const appoint = async (lineId: string, userId: string, client: Client) => {
    const id = (
      await principal.client.post('/appointments', {
        lineId,
        userIds: [userId],
        title: 'Incarico',
        duties: 'Le attività della voce.',
        startsOn: '2026-09-01',
        endsOn: '2027-06-30',
        respondBy: '2027-06-01',
        basis: 'hourly',
        hours: 2,
        hourlyRateCents: 5000,
      })
    ).json().ids[0] as string;
    await created(client.post(`/appointments/${id}/accept`));
    return id;
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    dsga = await addMember(s, 'dsga', 'Dsga Gialli');
    fundId = await created(
      dsga.client.post('/compensation/funds', {
        schoolYearId: s.yearId,
        kind: 'school_fund',
        title: 'FIS',
        amountCents: 1_000_000,
      }),
    );

    // Two meetings of a recovery course of Prof. Rossi, 50 minutes each.
    const courseId = await created(
      s.secretary.post('/support-courses', {
        schoolYearId: s.yearId,
        kind: 'recovery_course',
        subjectId: s.subjectId,
        title: 'Recupero di storia dell’arte',
        teacherId: s.teacher.userId,
        startsOn: '2026-09-14',
        endsOn: '2026-10-31',
      }),
    );
    for (const date of ['2026-09-28', '2026-09-21'])
      await created(
        s.teacher.client.post(`/support-courses/${courseId}/sessions`, {
          date,
          durationMinutes: 50,
          topic: 'Il Gotico',
          presentEnrollmentIds: [],
        }),
      );
    // A PCTO activity Prof. Rossi recorded twice (as for two students): it counts once.
    for (let i = 0; i < 2; i++)
      await h.owner.db.insert(pctoActivities).values({
        id: newId('pctoActivity'),
        schoolId: s.schoolId,
        studentId: s.studentId,
        schoolYearId: s.yearId,
        activity: 'Stage in biblioteca',
        startsOn: '2026-10-05',
        endsOn: '2026-10-09',
        minutes: 120 + i * 60,
        tutorName: 'Mario Bianchi',
        recordedBy: s.teacher.userId,
      });

    // Prof. Bianchi covers three hours of Prof. Rossi on Thursday 15/10: the third is one of
    // their hours at disposal, the fourth gives back owed minutes, only the second is extra.
    const [teaching] = await h.owner.db
      .select({ id: teachings.id })
      .from(teachings)
      .where(eq(teachings.teacherId, s.teacher.userId));
    const substitutionIds: string[] = [];
    for (const slot of [2, 3, 4]) {
      const id = newId('substitution');
      substitutionIds.push(id);
      await h.owner.db.insert(substitutions).values({
        id,
        schoolId: s.schoolId,
        classGroupId: s.classId,
        teachingId: teaching?.id as string,
        date: '2026-10-15',
        slot,
        substituteId: s.otherTeacher.userId,
        authorisedBy: principal.userId,
      });
    }
    await h.owner.db.insert(staffAvailability).values({
      id: newId('staffAvailability'),
      schoolId: s.schoolId,
      teacherId: s.otherTeacher.userId,
      weekday: 4,
      slot: 3,
      validFrom: '2026-09-01',
      recordedBy: principal.userId,
    });
    await h.owner.db.insert(hourBankEntries).values({
      id: newId('hourBankEntry'),
      schoolId: s.schoolId,
      teacherId: s.otherTeacher.userId,
      date: '2026-10-15',
      kind: 'recovered',
      minutes: 60,
      substitutionId: substitutionIds[2],
      recordedBy: principal.userId,
    });

    courseLine = await line('Corsi di recupero', ['recovery_course', 'pcto_tutoring']);
    courseAppointment = await appoint(courseLine, s.teacher.userId, s.teacher.client);
    coverAppointment = await appoint(
      await line('Ore eccedenti', ['cover_extra_hours']),
      s.otherTeacher.userId,
      s.otherTeacher.client,
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('proposes the hours and the dates of what the line pays', async () => {
    const r = await s.teacher.client.get(`/appointments/${courseAppointment}/suggested-report`);
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.sources).toEqual(['recovery_course', 'pcto_tutoring']);
    expect(body.hourRounding).toBe('down');
    // 2 × 50 minutes of the course + 180 of the PCTO activity, once.
    expect(body.minutes).toBe(280);
    expect(body.hours).toBe(4);
    expect(body.overAppointed).toBe(true);
    expect(body.lines).toEqual([
      {
        source: 'recovery_course',
        label: 'Corso di recupero «Recupero di storia dell’arte»',
        dates: ['2026-09-21', '2026-09-28'],
        minutes: 100,
      },
      {
        source: 'pcto_tutoring',
        label: 'PCTO, tutor: Stage in biblioteca',
        dates: ['2026-10-05'],
        minutes: 180,
      },
    ]);
    expect(body.activities).toContain('21/09/2026, 28/09/2026 (1 ora e 40 minuti)');
  });

  it('counts only the hours of cover beyond the timetable', async () => {
    const body = (
      await s.otherTeacher.client.get(`/appointments/${coverAppointment}/suggested-report`)
    ).json();
    expect(body.lines).toEqual([
      {
        source: 'cover_extra_hours',
        label: 'Ore eccedenti di supplenza',
        dates: ['2026-10-15'],
        minutes: 60,
      },
    ]);
    expect(body.hours).toBe(1);
  });

  it('follows the school’s rounding and the sources it sets on the line', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/compensation-report-settings', {
          hourRounding: 'up',
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      dsga.client.post('/school/compensation-report-settings', { hourRounding: 'nearest' }),
    );
    expect(
      (await dsga.client.get('/school/compensation-report-settings')).json().hourRounding,
    ).toBe('nearest');
    await created(
      dsga.client.post(`/compensation/lines/${courseLine}/report-sources`, {
        reportSources: ['recovery_course'],
      }),
    );
    const body = (
      await s.teacher.client.get(`/appointments/${courseAppointment}/suggested-report`)
    ).json();
    // 100 minutes: to the nearest hour, 2.
    expect(body.minutes).toBe(100);
    expect(body.hours).toBe(2);
    expect(body.overAppointed).toBe(false);
    const budget = (await dsga.client.get(`/compensation?schoolYearId=${s.yearId}`)).json();
    const lines = budget.funds[0].lines as { id: string; reportSources: string[] }[];
    expect(lines.find((l) => l.id === courseLine)?.reportSources).toEqual(['recovery_course']);
  });

  it('is for the person, the principal and the DSGA only', async () => {
    expect(
      error(await s.otherTeacher.client.get(`/appointments/${courseAppointment}/suggested-report`)),
    ).toEqual([404, 'appointment_not_found']);
    expect(
      (await principal.client.get(`/appointments/${courseAppointment}/suggested-report`))
        .statusCode,
    ).toBe(200);
    expect(
      error(
        await s.teacher.client.post(`/compensation/lines/${courseLine}/report-sources`, {
          reportSources: [],
        }),
      ),
    ).toEqual([403, 'role_required']);
  });
});
