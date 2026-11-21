import { auditLog, hourBankEntries } from '@registro/db';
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

const DEFAULTS = {
  recording: 'both',
  toleranceMinutes: 0,
  overtimeMinimumMinutes: 0,
  overtimeBlockMinutes: 1,
  offClosureKinds: ['local_holiday'],
  selfRecording: false,
};
// 13 October 2026 is a Tuesday; the month is over when the test runs.
const MONTH = '2026-10';

/**
 * PERS-13: the DSGA sets the service timetable, clock-ins come from the reader's file, the paper
 * sheet or by hand as the school chose, the month is closed into the hour bank and the person asks
 * for rest from the overtime credit at the personnel desk.
 */
describe.skipIf(!HAS_TEST_DATABASE)('presence of the personnel, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let assistant: { userId: string; client: Client };
  let closingId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = await addMember(s, 'dsga', 'DSGA');
    assistant = await addMember(s, 'school_assistant', 'Collaboratore Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  const month = async (client: Client) =>
    (await client.get(`/staff-attendance/months/${MONTH}/people/${assistant.userId}`)).json();

  it('starts with paper and reader both, and lets the presidenza or the DSGA change it', async () => {
    expect((await s.teacher.client.get('/school/staff-attendance-settings')).json()).toEqual(
      DEFAULTS,
    );
    expect(
      error(await s.teacher.client.post('/school/staff-attendance-settings', DEFAULTS)),
    ).toEqual([403, 'role_required']);
    await created(
      dsga.client.post('/school/staff-attendance-settings', { ...DEFAULTS, toleranceMinutes: 5 }),
    );
    expect((await s.teacher.client.get('/school/staff-attendance-settings')).json()).toMatchObject({
      toleranceMinutes: 5,
    });
    await created(principal.client.post('/school/staff-attendance-settings', DEFAULTS));
  });

  it('lets the DSGA set a timetable without overlaps', async () => {
    const block = {
      userId: assistant.userId,
      weekday: 2,
      kind: 'shift',
      startsAt: '07:30',
      endsAt: '14:42',
      validFrom: '2026-10-13',
      validTo: '2026-10-13',
    };
    await created(dsga.client.post('/staff-attendance/schedules', block));
    expect(
      error(
        await dsga.client.post('/staff-attendance/schedules', {
          ...block,
          startsAt: '14:00',
          endsAt: '17:00',
        }),
      ),
    ).toEqual([422, 'schedule_overlaps']);
    expect(error(await assistant.client.post('/staff-attendance/schedules', block))).toEqual([
      403,
      'role_required',
    ]);
    const mine = (
      await assistant.client.get(`/staff-attendance/people/${assistant.userId}/schedules`)
    ).json();
    expect(mine).toHaveLength(1);
  });

  it('reads the file of the reader once, reporting unknown badges', async () => {
    await created(
      dsga.client.post('/staff-attendance/badges', { userId: assistant.userId, code: '0042' }),
    );
    expect(
      error(
        await dsga.client.post('/staff-attendance/badges', { userId: dsga.userId, code: '0042' }),
      ),
    ).toEqual([409, 'badge_taken']);
    const content = [
      'badge;data;ora;verso',
      '0042;13/10/2026;07:30;E',
      '0042;13/10/2026;15:42;U',
      '0099;13/10/2026;07:30;E',
    ].join('\n');
    const first = (
      await dsga.client.post('/staff-attendance/clock-ins/import', { content })
    ).json();
    expect(first).toMatchObject({ imported: 2, duplicates: 0 });
    expect(first.errors).toHaveLength(1);
    const again = (
      await dsga.client.post('/staff-attendance/clock-ins/import', { content })
    ).json();
    expect(again).toMatchObject({ imported: 0, duplicates: 2 });
    expect((await month(dsga.client)).totals).toEqual({
      expectedMinutes: 432,
      workedMinutes: 492,
      lateMinutes: 0,
      owedMinutes: 0,
      overtimeMinutes: 60,
      anomalies: 0,
    });
  });

  it('takes only the sources the school chose; a correction by hand needs its reason', async () => {
    await created(
      principal.client.post('/school/staff-attendance-settings', {
        ...DEFAULTS,
        recording: 'paper',
      }),
    );
    expect(
      error(
        await dsga.client.post('/staff-attendance/clock-ins/batch', {
          punches: [{ badge: '0042', date: '2026-10-14', time: '08:00', direction: 'in' }],
        }),
      ),
    ).toEqual([422, 'source_not_used']);
    const punch = {
      userId: assistant.userId,
      date: '2026-10-14',
      time: '08:00',
      direction: 'in',
    };
    expect(
      error(await dsga.client.post('/staff-attendance/clock-ins', { ...punch, source: 'manual' })),
    ).toEqual([400, 'validation_failed']);
    const sheet = await created(
      dsga.client.post('/staff-attendance/clock-ins', { ...punch, source: 'sheet' }),
    );
    await created(
      dsga.client.post(`/staff-attendance/clock-ins/${sheet}/cancel`, {
        reason: 'Trascritta per errore',
      }),
    );
    await created(principal.client.post('/school/staff-attendance-settings', DEFAULTS));
  });

  it('closes the month into the hour bank, and then refuses changes to it', async () => {
    expect(
      error(
        await assistant.client.post('/staff-attendance/closings', {
          userId: assistant.userId,
          month: MONTH,
        }),
      ),
    ).toEqual([403, 'role_required']);
    closingId = await created(
      dsga.client.post('/staff-attendance/closings', { userId: assistant.userId, month: MONTH }),
    );
    const m = await month(assistant.client);
    expect(m.closing).toMatchObject({ overtimeMinutes: 60, owedMinutes: 0 });
    expect(m.hourBankBalance).toBe(-60);
    expect(
      error(
        await dsga.client.post('/staff-attendance/clock-ins', {
          userId: assistant.userId,
          date: '2026-10-13',
          time: '16:00',
          direction: 'out',
          source: 'manual',
          reason: 'Uscita dimenticata',
        }),
      ),
    ).toEqual([409, 'month_closed']);
    expect(
      error(
        await s.otherTeacher.client.get(
          `/staff-attendance/months/${MONTH}/people/${assistant.userId}`,
        ),
      ),
    ).toEqual([403, 'role_required']);
  });

  it('grants rest from the credit at the personnel desk, decided by the DSGA', async () => {
    expect(
      error(
        await assistant.client.post('/staff-attendance/rest-requests', {
          date: '2026-11-20',
          minutes: 90,
        }),
      ),
    ).toEqual([422, 'not_enough_credit']);
    // October is closed: rest dated in it would change a month already in the hour bank.
    expect(
      error(
        await assistant.client.post('/staff-attendance/rest-requests', {
          date: '2026-10-20',
          minutes: 30,
        }),
      ),
    ).toEqual([409, 'month_closed']);
    const id = await created(
      assistant.client.post('/staff-attendance/rest-requests', { date: '2026-11-20', minutes: 60 }),
    );
    expect(
      error(
        await principal.client.post(`/staff-attendance/rest-requests/${id}/decide`, {
          status: 'approved',
        }),
      ),
    ).toEqual([403, 'not_your_decision']);
    const queue = (await dsga.client.get('/staff-attendance/rest-requests/to-decide')).json();
    expect(queue.map((r: { id: string }) => r.id)).toEqual([id]);
    await created(
      dsga.client.post(`/staff-attendance/rest-requests/${id}/decide`, { status: 'approved' }),
    );
    expect(
      error(
        await dsga.client.post(`/staff-attendance/rest-requests/${id}/decide`, {
          status: 'approved',
        }),
      ),
    ).toEqual([409, 'already_decided']);
    expect((await month(assistant.client)).hourBankBalance).toBe(0);
  });

  it("sends a teacher's rest to who decides the teachers, as the school chose", async () => {
    await h.owner.db.insert(hourBankEntries).values({
      id: newId('hourBankEntry'),
      schoolId: s.schoolId,
      teacherId: s.teacher.userId,
      date: '2026-10-20',
      kind: 'recovered',
      minutes: 30,
      note: 'Straordinario',
      recordedBy: dsga.userId,
    });
    const id = await created(
      s.teacher.client.post('/staff-attendance/rest-requests', {
        date: '2026-11-23',
        minutes: 30,
      }),
    );
    const queue = (await dsga.client.get('/staff-attendance/rest-requests/to-decide')).json();
    expect(queue.map((r: { id: string }) => r.id)).not.toContain(id);
    expect(
      error(
        await dsga.client.post(`/staff-attendance/rest-requests/${id}/decide`, {
          status: 'approved',
        }),
      ),
    ).toEqual([403, 'not_your_decision']);
    const mine = (await principal.client.get('/staff-attendance/rest-requests/to-decide')).json();
    expect(mine.map((r: { id: string }) => r.id)).toContain(id);
    await created(
      principal.client.post(`/staff-attendance/rest-requests/${id}/decide`, { status: 'approved' }),
    );
  });

  it('reopens a month by cancelling its movements, every step audited', async () => {
    await created(
      dsga.client.post(`/staff-attendance/closings/${closingId}/cancel`, {
        reason: 'Uscita del 13 da correggere',
      }),
    );
    const m = await month(dsga.client);
    expect(m.closing).toBeNull();
    // The rest granted stays: 60 minutes owed now that the overtime is out of the bank.
    expect(m.hourBankBalance).toBe(60);
    const actions = (
      await h.owner.db.select().from(auditLog).where(eq(auditLog.schoolId, s.schoolId))
    ).map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'school.staff_attendance_settings',
        'staff_schedule.create',
        'staff_badge.create',
        'staff_clock_in.import',
        'staff_clock_in.create',
        'staff_clock_in.cancel',
        'staff_attendance.close',
        'staff_rest_request.create',
        'staff_rest_request.decide',
        'staff_attendance.reopen',
      ]),
    );
  });
});
