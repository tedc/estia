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

/** The presidenza records the assignments; the whole staff reads the organigram of the year. */
describe.skipIf(!HAS_TEST_DATABASE)('organigram, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  let dsga: { userId: string; client: Client };
  let janitor: { userId: string; client: Client };
  const assignment = (extra: Record<string, unknown> = {}) => ({
    schoolYearId: s.yearId,
    userId: s.otherTeacher.userId,
    kind: 'strategic_function',
    title: 'Area 2 – Inclusione',
    startsOn: '2026-09-01',
    ...extra,
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    dsga = await addMember(s, 'dsga', 'Dsga Gialli');
    janitor = await addMember(s, 'school_assistant', 'Collaboratore Blu');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets only the presidenza record an assignment, of a member of the staff', async () => {
    expect(error(await s.teacher.client.post('/staff-assignments', assignment()))).toEqual([
      403,
      'role_required',
    ]);
    expect(error(await s.secretary.post('/staff-assignments', assignment()))).toEqual([
      403,
      'role_required',
    ]);
    // A user of another school, a parent: not staff of this school.
    expect(
      error(
        await principal.client.post(
          '/staff-assignments',
          assignment({ userId: other.teacher.userId }),
        ),
      ),
    ).toEqual([400, 'not_a_staff_member']);
    expect(
      error(
        await principal.client.post('/staff-assignments', assignment({ userId: s.parent.userId })),
      ),
    ).toEqual([400, 'not_a_staff_member']);
    expect(
      error(await principal.client.post('/staff-assignments', assignment({ kind: 'pcto_tutor' }))),
    ).toEqual([400, 'class_required']);
    expect(
      error(
        await principal.client.post(
          '/staff-assignments',
          assignment({ kind: 'pcto_tutor', classGroupId: other.classId }),
        ),
      ),
    ).toEqual([404, 'class_not_found']);
    expect(
      error(
        await principal.client.post('/staff-assignments', assignment({ startsOn: '2026-08-01' })),
      ),
    ).toEqual([400, 'outside_school_year']);
    await created(principal.client.post('/staff-assignments', assignment()));
    await created(
      principal.client.post(
        '/staff-assignments',
        assignment({
          userId: s.teacher.userId,
          kind: 'pcto_tutor',
          title: 'Tutor PCTO',
          classGroupId: s.classId,
        }),
      ),
    );
    await created(
      principal.client.post(
        '/staff-assignments',
        assignment({ userId: janitor.userId, kind: 'safety', title: 'Addetto antincendio' }),
      ),
    );
  });

  it('shows the organigram to the whole staff, not to the families', async () => {
    await created(
      s.secretary.post(`/classes/${s.classId}/coordinator`, { teacherId: s.teacher.userId }),
    );
    const committee = await created(
      principal.client.post('/bodies', {
        schoolYearId: s.yearId,
        kind: 'committee',
        name: 'Commissione accoglienza multiculturale',
      }),
    );
    await created(
      principal.client.post(`/bodies/${committee}/members`, {
        userId: s.teacher.userId,
        displayName: 'Prof. Rossi',
        role: 'member',
        startsOn: '2026-09-01',
      }),
    );
    await created(
      principal.client.post(`/bodies/${committee}/members`, {
        userId: s.otherTeacher.userId,
        displayName: 'Prof. Bianchi',
        role: 'chair',
        startsOn: '2026-09-01',
      }),
    );

    expect(error(await s.parent.client.get(`/organigram?schoolYearId=${s.yearId}`))).toEqual([
      403,
      'role_required',
    ]);
    const chart = (await janitor.client.get(`/organigram?schoolYearId=${s.yearId}`)).json();
    expect(chart.leadership).toEqual([
      { userId: principal.userId, displayName: 'Dirigente Neri', role: 'principal' },
      { userId: dsga.userId, displayName: 'Dsga Gialli', role: 'dsga' },
    ]);
    expect(
      chart.assignments.map(
        (a: { kind: string; displayName: string; className: string | null }) => [
          a.kind,
          a.displayName,
          a.className,
        ],
      ),
    ).toEqual([
      ['strategic_function', 'Prof. Bianchi', null],
      ['pcto_tutor', 'Prof. Rossi', '4ª B'],
      ['safety', 'Collaboratore Blu', null],
    ]);
    expect(chart.coordinators).toEqual([
      {
        classGroupId: s.classId,
        className: '4ª B',
        coordinator: { userId: s.teacher.userId, displayName: 'Prof. Rossi' },
      },
      { classGroupId: s.otherClassId, className: '5ª A', coordinator: null },
    ]);
    expect(chart.groups).toEqual([
      {
        bodyId: committee,
        kind: 'committee',
        name: 'Commissione accoglienza multiculturale',
        members: [
          { userId: s.otherTeacher.userId, displayName: 'Prof. Bianchi', role: 'chair' },
          { userId: s.teacher.userId, displayName: 'Prof. Rossi', role: 'member' },
        ],
      },
    ]);
    // Another school sees nothing of this one.
    expect(error(await other.teacher.client.get(`/organigram?schoolYearId=${s.yearId}`))).toEqual([
      404,
      'school_year_not_found',
    ]);
  });

  it('cancels an assignment once, with the reason', async () => {
    const id = await created(
      principal.client.post(
        '/staff-assignments',
        assignment({ kind: 'referent', title: 'Referente bullismo' }),
      ),
    );
    expect(
      error(await s.teacher.client.post(`/staff-assignments/${id}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'role_required']);
    expect(
      error(await principal.client.post(`/staff-assignments/${id}/cancel`, { reason: '' })),
    ).toEqual([400, 'validation_failed']);
    await created(
      principal.client.post(`/staff-assignments/${id}/cancel`, { reason: 'Nominato per errore' }),
    );
    expect(
      error(await principal.client.post(`/staff-assignments/${id}/cancel`, { reason: 'Di nuovo' })),
    ).toEqual([422, 'already_cancelled']);
    const chart = (await s.teacher.client.get(`/organigram?schoolYearId=${s.yearId}`)).json();
    expect(chart.assignments.map((a: { id: string }) => a.id)).not.toContain(id);
  });
});
