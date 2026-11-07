import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';

// A Thursday (ISO weekday 4).
const DAY = '2026-11-05';

type Candidate = { displayName: string; reasons: string[]; availableKind: string | null };

/** Cover by plesso and hours at disposal with their kind (SUB-4). */
describe.skipIf(!HAS_TEST_DATABASE)('cover by plesso and kinds of hours at disposal', () => {
  let h: Harness;
  let s: SchoolFixture;
  let vice: { userId: string; client: Client };
  let viaRoma: string;
  let collina: string;
  const teacher = (name: string) => addMember(s, 'teacher', name);
  const post = (teacherId: string, classGroupId: string, subjectId: string) =>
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
  const disposal = (teacherId: string, kind: string, note?: string) =>
    created(
      s.secretary.post('/staff-availability', {
        teacherId,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
        kind,
        ...(note ? { note } : {}),
      }),
    );
  const candidates = async (query = '') => {
    const board = (await vice.client.get(`/cover/dashboard?date=${DAY}${query}`)).json();
    return { board, list: (board.uncovered[0]?.candidates ?? []) as Candidate[] };
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    viaRoma = await created(s.secretary.post('/campuses', { name: 'Sede di via Roma' }));
    collina = await created(s.secretary.post('/campuses', { name: 'Sede in collina' }));
    await created(
      s.secretary.post(`/classes/${s.classId}/course`, { courseId: null, campusId: viaRoma }),
    );
    await created(
      s.secretary.post(`/classes/${s.otherClassId}/course`, { courseId: null, campusId: collina }),
    );
    const [rossi] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await hour(rossi.id, 2);

    const pot = await teacher('Prof. Potenziamento');
    await post(pot.userId, s.classId, s.otherSubjectId);
    await disposal(pot.userId, 'enhancement', 'Potenziamento di matematica');
    const support = await teacher('Prof. Ora D');
    await post(support.userId, s.classId, s.otherSubjectId);
    await disposal(support.userId, 'support_disposal');
    const plain = await teacher('Prof. Disposizione');
    await post(plain.userId, s.classId, s.otherSubjectId);
    await disposal(plain.userId, 'disposal');
    // Teaches only up the hill: not proposed on the dashboard of via Roma.
    const hill = await teacher('Prof. Collina');
    await post(hill.userId, s.otherClassId, s.otherSubjectId);
    // Teaches in both plessi, nothing next to the 2nd hour: «check where they are».
    const both = await teacher('Prof. Due Sedi');
    await post(both.userId, s.classId, s.otherSubjectId);
    await hour(await post(both.userId, s.otherClassId, s.subjectId), 5);
    // No class at all: proposed everywhere.
    await teacher('Prof. Senza Classi');

    await created(
      s.secretary.post('/staff-absences', {
        userId: s.teacher.userId,
        kind: 'illness',
        startsOn: DAY,
        endsOn: DAY,
        fromSlot: 2,
        toSlot: 2,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('takes the «D» of support first, then plain disposal, then potenziamento, saying why', async () => {
    const { list } = await candidates();
    expect(list.slice(0, 3).map((c) => c.displayName)).toEqual([
      'Prof. Ora D',
      'Prof. Disposizione',
      'Prof. Potenziamento',
    ]);
    expect(list[0]).toMatchObject({ availableKind: 'support_disposal' });
    expect(list[2]?.reasons).toEqual(expect.arrayContaining(['available', 'enhancement']));
    const hours = (await s.secretary.get('/staff-availability?on=2026-11-05')).json();
    expect(hours).toContainEqual(
      expect.objectContaining({
        teacherName: 'Prof. Potenziamento',
        kind: 'enhancement',
        note: 'Potenziamento di matematica',
      }),
    );
  });

  it('shows one plesso with its teachers and those with no class; flags who teaches in two', async () => {
    const all = (await candidates()).list.map((c) => c.displayName);
    expect(all).toContain('Prof. Collina');
    const { board, list } = await candidates(`&campusId=${viaRoma}`);
    const names = list.map((c) => c.displayName);
    expect(names).not.toContain('Prof. Collina');
    expect(names).toContain('Prof. Senza Classi');
    expect(list.find((c) => c.displayName === 'Prof. Due Sedi')?.reasons).toContain('check_campus');
    expect(board.uncovered).toHaveLength(1);
    const hill = (await candidates(`&campusId=${collina}`)).board;
    expect(hill.uncovered).toEqual([]);
  });
});
