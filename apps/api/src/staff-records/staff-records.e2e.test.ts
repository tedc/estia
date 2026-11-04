import { addDays, isoWeekday } from '@registro/domain';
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

let DAY = addDays(todayInItaly(), 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

/** The personal file: legal position with its history, degrees, and the fascicolo in the protocol. */
describe.skipIf(!HAS_TEST_DATABASE)('personal file of the personnel, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('keeps the legal position as rows from a date, cancelled and never rewritten', async () => {
    const userId = s.teacher.userId;
    const first = await created(
      s.secretary.post('/staff-requests/contracts', {
        userId,
        validFrom: '2025-09-01',
        serviceStartOn: '2025-09-01',
        qualification: 'teacher',
        employmentKind: 'fixed_term_june',
        competitionClass: 'a-12',
        weeklyMinutes: 1080,
      }),
    );
    await created(
      s.secretary.post('/staff-requests/contracts', {
        userId,
        validFrom: '2026-09-01',
        serviceStartOn: '2025-09-01',
        qualification: 'teacher',
        employmentKind: 'permanent',
        competitionClass: 'A-12',
        weeklyMinutes: 1080,
      }),
    );
    expect(
      error(
        await s.secretary.post('/staff-requests/contracts', {
          userId,
          validFrom: '2026-09-01',
          serviceStartOn: '2026-09-01',
          serviceEndOn: '2026-06-30',
        }),
      ),
    ).toEqual([400, 'dates_out_of_order']);
    await created(s.secretary.post(`/staff-contracts/${first}/cancel`, { reason: 'Errore' }));

    const record = (await s.secretary.get(`/staff-records/${userId}`)).json();
    expect(record.current).toMatchObject({ employmentKind: 'permanent', competitionClass: 'A-12' });
    expect(record.contracts.map((c: { cancelled: boolean }) => c.cancelled)).toEqual([false, true]);
    expect(record.contracts[1].competitionClass).toBe('A-12');
  });

  it('is read by the office and by the person, nobody else', async () => {
    await created(
      s.secretary.post(`/staff-records/${s.teacher.userId}/degrees`, {
        title: 'Laurea magistrale in Storia dell’arte',
        institution: 'Università di Firenze',
        year: 2010,
      }),
    );
    expect(
      (await s.teacher.client.get(`/staff-records/${s.teacher.userId}`)).json().degrees,
    ).toHaveLength(1);
    expect(error(await s.otherTeacher.client.get(`/staff-records/${s.teacher.userId}`))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await s.teacher.client.post(`/staff-records/${s.teacher.userId}/degrees`, {
          title: 'Altro titolo',
        }),
      ),
    ).toEqual([403, 'role_required']);
    // Another school's person is not named.
    expect(error(await s.secretary.get(`/staff-records/${other.teacher.userId}`))).toEqual([
      404,
      'member_not_found',
    ]);
  });

  it('opens the fascicolo personale once, and the personnel desk files in it by itself', async () => {
    const userId = s.teacher.userId;
    await created(s.secretary.post(`/staff-records/${userId}/file`));
    expect(error(await s.secretary.post(`/staff-records/${userId}/file`))).toEqual([
      409,
      'file_exists',
    ]);
    const requestId = (
      await s.teacher.client.post('/staff-requests', {
        kind: 'holiday',
        startsOn: DAY,
        endsOn: DAY,
      })
    ).json().id;
    await principal.client.post(`/staff-requests/${requestId}/decide`, { status: 'approved' });

    const mine = (await s.teacher.client.get(`/staff-records/${userId}`)).json();
    expect(mine.file.signature).toMatch(/^VII\/\d{4}\/\d+$/);
    expect(mine.file.entries).toHaveLength(2);
    expect(mine.file.entries.every((e: { subject: string }) => e.subject !== 'Riservato')).toBe(
      true,
    );
  });
});
