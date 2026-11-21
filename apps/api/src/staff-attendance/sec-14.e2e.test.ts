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

// SEC-14 (audit of 20/11, B5): nobody records their own presence or hours. The office of the
// personnel gets 400 `own_record` on its own clock-in, the closing of its own month, an entry of
// its own hour bank and their annulment, unless the school allows it (`selfRecording` of
// /school/staff-attendance-settings, false at first). For someone else it passes as before.
describe.skipIf(!HAS_TEST_DATABASE)('nobody records their own hours (SEC-14)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  const punch = (userId: string) => ({
    userId,
    date: '2026-10-13',
    time: '07:30',
    direction: 'in',
    source: 'sheet',
  });
  const bank = (teacherId: string) => ({
    teacherId,
    date: '2026-10-13',
    kind: 'recovered',
    minutes: 60,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    dsga = await addMember(s, 'dsga', 'DSGA');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the own clock-in, month and hour bank; someone else’s passes', async () => {
    expect(
      error(await dsga.client.post('/staff-attendance/clock-ins', punch(dsga.userId))),
    ).toEqual([400, 'own_record']);
    expect(
      error(
        await dsga.client.post('/staff-attendance/closings', {
          userId: dsga.userId,
          month: '2026-10',
        }),
      ),
    ).toEqual([400, 'own_record']);
    expect(error(await dsga.client.post('/hour-bank-entries', bank(dsga.userId)))).toEqual([
      400,
      'own_record',
    ]);

    // Recorded by another person of the office, the DSGA's hours cannot be annulled by the DSGA.
    const clockIn = await created(
      principal.client.post('/staff-attendance/clock-ins', punch(dsga.userId)),
    );
    const entry = await created(principal.client.post('/hour-bank-entries', bank(dsga.userId)));
    expect(
      error(
        await dsga.client.post(`/staff-attendance/clock-ins/${clockIn}/cancel`, {
          reason: 'Errore',
        }),
      ),
    ).toEqual([400, 'own_record']);
    expect(
      error(await dsga.client.post(`/hour-bank-entries/${entry}/cancel`, { reason: 'Errore' })),
    ).toEqual([400, 'own_record']);
    await created(
      principal.client.post(`/hour-bank-entries/${entry}/cancel`, { reason: 'Errore' }),
    );

    // For someone else, as before.
    await created(dsga.client.post('/staff-attendance/clock-ins', punch(s.teacher.userId)));
    await created(dsga.client.post('/hour-bank-entries', bank(s.teacher.userId)));
  });

  it('refuses the own rows of an import, takes the others', async () => {
    const settings = (await principal.client.get('/school/staff-attendance-settings')).json();
    await created(
      principal.client.post('/school/staff-attendance-settings', {
        ...settings,
        recording: 'both',
      }),
    );
    const result = await dsga.client.post('/staff-attendance/clock-ins/batch', {
      punches: [
        { userId: dsga.userId, date: '2026-10-15', time: '07:30', direction: 'in' },
        { userId: s.teacher.userId, date: '2026-10-15', time: '07:31', direction: 'in' },
      ],
    });
    expect(result.statusCode).toBe(201);
    expect(result.json()).toMatchObject({ imported: 1, duplicates: 0 });
    expect(result.json().errors.map((e: { line: number }) => e.line)).toEqual([1]);
    await created(principal.client.post('/school/staff-attendance-settings', settings));
  });

  it('lets the school allow it, changed by the presidenza only', async () => {
    const settings = (await principal.client.get('/school/staff-attendance-settings')).json();
    expect(settings.selfRecording).toBe(false);
    // The DSGA changes the other rules, not the one about their own hours.
    expect(
      error(
        await dsga.client.post('/school/staff-attendance-settings', {
          ...settings,
          selfRecording: true,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      dsga.client.post('/school/staff-attendance-settings', { ...settings, toleranceMinutes: 5 }),
    );
    await created(principal.client.post('/school/staff-attendance-settings', settings));
    await created(
      principal.client.post('/school/staff-attendance-settings', {
        ...settings,
        selfRecording: true,
      }),
    );
    await created(dsga.client.post('/hour-bank-entries', bank(dsga.userId)));
    await created(
      dsga.client.post('/staff-attendance/clock-ins', { ...punch(dsga.userId), time: '08:00' }),
    );
    // The own check passes: what refuses now is the month itself (no service timetable).
    expect(
      error(
        await dsga.client.post('/staff-attendance/closings', {
          userId: dsga.userId,
          month: '2026-10',
        }),
      ),
    ).toEqual([422, 'no_schedule']);
    // An older client leaves the choice out: it stays.
    const { selfRecording: _, ...older } = settings;
    await created(principal.client.post('/school/staff-attendance-settings', older));
    expect((await dsga.client.get('/school/staff-attendance-settings')).json().selfRecording).toBe(
      true,
    );
    await created(
      principal.client.post('/school/staff-attendance-settings', {
        ...settings,
        selfRecording: false,
      }),
    );
    expect(error(await dsga.client.post('/hour-bank-entries', bank(dsga.userId)))).toEqual([
      400,
      'own_record',
    ]);
  });
});
