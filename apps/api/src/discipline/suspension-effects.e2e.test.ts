import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

/** A suspension is told to the family and shows in the roll call, never as an absence to justify. */
describe.skipIf(!HAS_TEST_DATABASE)('disciplinary suspension: family and roll call', () => {
  let h: Harness;
  let s: SchoolFixture;
  let measure: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    measure = await created(
      s.secretary.post('/disciplinary-measures', {
        studentId: s.studentId,
        body: 'class_council',
        kind: 'suspension',
        decidedOn: '2026-10-16',
        startsOn: '2026-10-19',
        days: 2,
        description: 'Comportamento offensivo verso un compagno, reiterato.',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('notifies the family of the measure', async () => {
    const mine = (await s.parent.client.get('/me/notifications')).json();
    expect(mine.filter((n: { targetId: string }) => n.targetId === measure).length).toBeGreaterThan(
      0,
    );
    expect(mine.find((n: { targetId: string }) => n.targetId === measure)).toMatchObject({
      kind: 'note',
    });
  });

  it('shows the suspended days in the roll call, with nothing to justify', async () => {
    const status = async (date: string) =>
      (await s.teacher.client.get(`/classes/${s.classId}/roll-call?date=${date}&slot=1`))
        .json()
        .students.map((x: { status: string }) => x.status);
    expect(await status('2026-10-19')).toEqual(['suspended']);
    expect(await status('2026-10-20')).toEqual(['suspended']);
    expect(await status('2026-10-21')).toEqual(['present']);
    const overview = (await s.parent.client.get(`/students/${s.studentId}/overview`)).json();
    expect(overview.attendance).toEqual([]);
  });
});
