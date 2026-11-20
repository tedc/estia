import { auditLog } from '@registro/db';
import { addDays, isoWeekday } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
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
import { todayInItaly } from '../common/access';

const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();

/** The school's criteria: read by the staff, changed by the presidenza, used by the register. */
describe.skipIf(!HAS_TEST_DATABASE)('school criteria, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
  });

  afterAll(async () => {
    await h?.close();
  });

  const groups = [
    [
      'scrutiny-settings',
      { gradeProposalThreshold: 0.5, maxDebtSubjects: 3, recomputeKeepsEdited: true },
      { gradeProposalThreshold: 0.8, maxDebtSubjects: 2, recomputeKeepsEdited: false },
    ],
    [
      'organisation-settings',
      { convocationNoticeDays: 5, studentsPerCompanion: 15, tripDisabilityCompanionRatio: 1 },
      { convocationNoticeDays: 1, studentsPerCompanion: 10, tripDisabilityCompanionRatio: 2 },
    ],
    [
      'risk-settings',
      {
        absenceShare: 0.15,
        gradeDrop: 1,
        disciplinaryNotes: 3,
        insufficientSubjects: 3,
        attendanceWarningShare: 0.8,
        dropoutAudience: 'class_teachers',
      },
      {
        absenceShare: 0.05,
        gradeDrop: 0.5,
        disciplinaryNotes: 1,
        insufficientSubjects: 1,
        attendanceWarningShare: 0.7,
        dropoutAudience: 'class_teachers',
      },
    ],
    [
      'hours-settings',
      { civicEducationHours: 33, orientationHours: 30 },
      { civicEducationHours: 40, orientationHours: 20 },
    ],
    [
      'assessment-settings',
      { countedKinds: ['written', 'oral', 'practical', 'graphic'] },
      { countedKinds: ['written', 'practical'] },
    ],
    [
      'assessment-paper-settings',
      { release: 'day_after', classTeachersRead: false },
      { release: 'assessment_day', classTeachersRead: true },
    ],
    [
      'register-settings',
      { topicCorrectionDays: 0, justificationChannel: 'both', annulOthersRoles: [] },
      { topicCorrectionDays: 3, justificationChannel: 'register', annulOthersRoles: ['secretary'] },
    ],
    ['meeting-settings', { meetingDayBlocksPerTeacher: 1 }, { meetingDayBlocksPerTeacher: 2 }],
    [
      'extra-hours-settings',
      { supportKinds: ['recovery_course', 'help_desk'], substitutionUnit: 'lesson' },
      { supportKinds: ['help_desk', 'enrichment'], substitutionUnit: 'minutes' },
    ],
    [
      'meeting-reminder-settings',
      { daysBefore: 1, time: '18:00' },
      { daysBefore: 2, time: '09:30' },
    ],
    [
      'substitution-signature-settings',
      { acknowledgement: 'both', lessonSignature: 'both' },
      { acknowledgement: 'paper', lessonSignature: 'register' },
    ],
    [
      'recovery-opt-out-settings',
      { adultStudentDeclares: true, deadlineDays: null },
      { adultStudentDeclares: false, deadlineDays: 15 },
    ],
    [
      'hiring-settings',
      {
        convokeCount: 1,
        responseHours: 24,
        excludeRefusals: true,
        offerToEmployed: false,
        contactNote: '',
      },
      {
        convokeCount: 3,
        responseHours: 48,
        excludeRefusals: false,
        offerToEmployed: true,
        contactNote: 'Rispondere a supplenze@example.test',
      },
    ],
    ['push-settings', { detail: 'kind' }, { detail: 'generic' }],
    [
      'booking-settings',
      {
        maxMinutes: 480,
        maxRepeatWeeks: 40,
        timetableBlocks: true,
        unknownBellBlocksDay: true,
        approvers: 'office',
      },
      {
        maxMinutes: 240,
        maxRepeatWeeks: 20,
        timetableBlocks: false,
        unknownBellBlocksDay: false,
        approvers: 'presidenza',
      },
    ],
    [
      'preservation-settings',
      { mode: 'service', sendsEmptyDays: true, deadlineWorkingDays: 1, workingSaturday: false },
      { mode: 'manual', sendsEmptyDays: false, deadlineWorkingDays: 2, workingSaturday: true },
    ],
    [
      'plan-signature-settings',
      { adultSigners: 'student_and_guardians' },
      { adultSigners: 'student' },
    ],
    [
      'plan-signature-channel-settings',
      { pei: 'both', pdp: 'both', pfi: 'both', pfp: 'both', quorum: 'any' },
      { pei: 'paper', pdp: 'register', pfi: 'both', pfp: 'paper', quorum: 'all' },
    ],
    [
      'payment-settings',
      { creditorName: null, creditorTaxCode: null, cbillCode: null, creditorInfo: null },
      {
        creditorName: 'IIS di Prova',
        creditorTaxCode: '80012345678',
        cbillCode: 'AB12C',
        creditorInfo: null,
      },
    ],
    ['consent-channel-settings', { answer: 'both' }, { answer: 'paper' }],
    [
      'family-act-settings',
      {
        pickupDelegation: 'both',
        standingPermission: 'both',
        earlyExit: 'both',
        earlyExitDeciders: 'class_teachers',
      },
      {
        pickupDelegation: 'paper',
        standingPermission: 'register',
        earlyExit: 'both',
        earlyExitDeciders: 'presidenza',
      },
    ],
    [
      'collegial-signature-settings',
      { attendance: 'both', minutes: 'both', board: 'both', boardTeachersSign: true },
      { attendance: 'register', minutes: 'register', board: 'paper', boardTeachersSign: false },
    ],
    [
      'discipline-paper-settings',
      {
        measureNotice: 'both',
        appeal: 'both',
        noteAcknowledgement: 'both',
        noteAcknowledgementScope: 'disciplinary',
      },
      {
        measureNotice: 'paper',
        appeal: 'register',
        noteAcknowledgement: 'paper',
        noteAcknowledgementScope: 'all',
      },
    ],
    [
      'meeting-report-card-settings',
      { meetingBooking: 'both', reportCardReceipt: 'both' },
      { meetingBooking: 'paper', reportCardReceipt: 'register' },
    ],
  ] as const;

  it('reads the defaults of the law and the usual practice', async () => {
    for (const [path, defaults] of groups)
      expect((await s.teacher.client.get(`/school/${path}`)).json(), path).toEqual(defaults);
  });

  it('is changed by the presidenza only', async () => {
    for (const [path, , changed] of groups) {
      expect(error(await s.teacher.client.post(`/school/${path}`, changed)), path).toEqual([
        403,
        'role_required',
      ]);
      expect(error(await s.secretary.post(`/school/${path}`, changed)), path).toEqual([
        403,
        'role_required',
      ]);
      await created(principal.client.post(`/school/${path}`, changed));
      expect((await s.teacher.client.get(`/school/${path}`)).json(), path).toEqual(changed);
    }
    expect(error(await s.parent.client.get('/school/risk-settings'))).toEqual([
      403,
      'role_required',
    ]);
  });

  it('applies the new notice for convening a body', async () => {
    const board = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'teachers_board',
        name: 'Collegio dei docenti',
      }),
    );
    // One day of notice is enough now (it was five).
    await created(
      s.secretary.post(`/bodies/${board}/meetings`, {
        scheduledAt: inDays(2),
        place: 'Aula magna',
        agenda: ['Varie'],
        notify: false,
      }),
    );
  });

  it('applies the notice the regulations set for a kind of body', async () => {
    expect((await s.teacher.client.get('/school/convocation-settings')).json()).toEqual({
      noticeDaysByKind: {},
    });
    const byKind = { noticeDaysByKind: { school_council: 7 } };
    expect(error(await s.secretary.post('/school/convocation-settings', byKind))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await principal.client.post('/school/convocation-settings', {
          noticeDaysByKind: { school_council: 61 },
        }),
      ),
    ).toEqual([400, 'validation_failed']);
    await created(principal.client.post('/school/convocation-settings', byKind));
    expect((await s.teacher.client.get('/school/convocation-settings')).json()).toEqual(byKind);
    const audited = await h.owner.db
      .select()
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'school.convocation_settings'), eq(auditLog.targetId, s.schoolId)),
      );
    expect(audited.map((r) => r.details)).toEqual([expect.objectContaining(byKind)]);

    const council = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'school_council',
        name: 'Consiglio d’istituto',
      }),
    );
    const meeting = {
      scheduledAt: inDays(2),
      place: 'Aula magna',
      agenda: ['Bilancio'],
      notify: false,
    };
    // Seven days for the school council, the school's one day for the other bodies.
    expect(error(await s.secretary.post(`/bodies/${council}/meetings`, meeting))).toEqual([
      422,
      'notice_too_short',
    ]);
    await created(
      s.secretary.post(`/bodies/${council}/meetings`, { ...meeting, urgentReason: 'Scadenza' }),
    );
    await created(
      s.secretary.post(`/bodies/${council}/meetings`, { ...meeting, scheduledAt: inDays(8) }),
    );
    // Left out again, the kind falls back on the school's notice.
    await created(principal.client.post('/school/convocation-settings', { noticeDaysByKind: {} }));
    await created(s.secretary.post(`/bodies/${council}/meetings`, meeting));
  });

  it('applies the new yearly hours to the class', async () => {
    const report = (await s.teacher.client.get(`/classes/${s.classId}/mandatory-hours`)).json();
    const [civic, orientation] = report.requirements;
    expect(civic).toMatchObject({ tag: 'civic_education', requiredMinutes: 40 * 60 });
    expect(orientation).toMatchObject({ tag: 'orientation', requiredMinutes: 20 * 60 });
  });

  it('applies the new risk thresholds to the statistics', async () => {
    // One insufficient subject is a signal now (it took three).
    await created(
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date: '2026-10-19',
        kind: 'oral',
        written: '4',
      }),
    );
    const risk = (await s.teacher.client.get(`/classes/${s.classId}/statistics/risk`)).json();
    expect(risk.students).toEqual([
      expect.objectContaining({
        studentId: s.studentId,
        signals: expect.arrayContaining(['insufficient_subjects']),
      }),
    ]);
  });

  it('values «+» as the presidenza decides, for new grades only', async () => {
    const grade = (date: string) =>
      s.teacher.client.post('/grades', {
        studentId: s.studentId,
        subjectId: s.subjectId,
        date,
        kind: 'written',
        written: '6+',
      });
    const before = await created(grade('2026-10-20'));
    expect(
      error(
        await s.teacher.client.post('/school/grade-scale-settings', {
          plusValue: 0.5,
          minusValue: 0.25,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/grade-scale-settings', { plusValue: 0.5, minusValue: 0.25 }),
    );
    const after = await created(grade('2026-10-21'));
    const grades = (
      await s.teacher.client.get(`/classes/${s.classId}/grades?subjectId=${s.subjectId}`)
    ).json();
    const value = (id: string) => Number(grades.find((g: { id: string }) => g.id === id).value);
    expect(value(before)).toBe(6.25);
    expect(value(after)).toBe(6.5);
  });

  it('applies the CCNL limits the school sets to the personnel desk', async () => {
    let day = addDays(todayInItaly(), 10);
    while (isoWeekday(day) > 5) day = addDays(day, 1);
    const holiday = { kind: 'holiday', startsOn: day, endsOn: day };
    await created(
      principal.client.post('/school/staff-leave-settings', {
        holidayDaysPerYear: 32,
        personalDaysPerYear: 3,
        law104DaysPerMonth: 3,
        shortPermitMaxMinutes: 120,
        shortPermitMinutesPerYear: 1080,
        noticeDays: 30,
      }),
    );
    expect(error(await s.teacher.client.post('/staff-requests', holiday))).toEqual([
      422,
      'notice_too_short',
    ]);
    await created(
      principal.client.post('/school/staff-leave-settings', {
        holidayDaysPerYear: 32,
        personalDaysPerYear: 3,
        law104DaysPerMonth: 3,
        shortPermitMaxMinutes: 120,
        shortPermitMinutesPerYear: 1080,
        noticeDays: 5,
      }),
    );
    expect((await s.teacher.client.post('/staff-requests', holiday)).statusCode).toBe(201);
  });

  it('applies the quorum of the regulations to the deliberations', async () => {
    const board = await created(
      s.secretary.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'school_council',
        name: 'Consiglio d’istituto',
      }),
    );
    for (const userId of [s.teacher.userId, s.otherTeacher.userId, s.parent.userId])
      await created(
        s.secretary.post(`/bodies/${board}/members`, {
          userId,
          displayName: 'Componente',
          role: 'member',
          startsOn: '2026-09-01',
        }),
      );
    const meeting = await created(
      s.secretary.post(`/bodies/${board}/meetings`, {
        scheduledAt: inDays(3),
        place: 'Aula magna',
        agenda: ['Bilancio'],
        notify: false,
      }),
    );
    const detail = (await s.secretary.get(`/body-meetings/${meeting}`)).json();
    // All present but one.
    await created(
      s.secretary.post(`/body-meetings/${meeting}/attendance`, {
        entries: detail.attendance.map((a: { id: string }, i: number) => ({
          attendanceId: a.id,
          present: i > 0,
        })),
      }),
    );
    const vote = () =>
      s.secretary.post(`/body-meetings/${meeting}/deliberations`, {
        agendaItemId: detail.agenda[0].id,
        title: 'Approvazione del bilancio',
        text: 'Il consiglio approva il bilancio.',
        votesFor: detail.attendance.length - 1,
        votesAgainst: 0,
        abstentions: 0,
      });
    await created(
      principal.client.post('/school/deliberation-settings', {
        allMembersFor: ['school_council'],
        tieRule: 'chair_prevails',
      }),
    );
    expect(error(await vote())).toEqual([422, 'quorum_not_reached']);
    await created(
      principal.client.post('/school/deliberation-settings', {
        allMembersFor: [],
        tieRule: 'chair_prevails',
      }),
    );
    expect((await vote()).statusCode).toBe(201);
  });
});
