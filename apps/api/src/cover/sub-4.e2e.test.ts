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

type Candidate = {
  displayName: string;
  reasons: string[];
  availableType: { id: string; name: string } | null;
};

/** Cover by plesso, and hours at disposal by the school's own types and criteria (SUB-4). */
describe.skipIf(!HAS_TEST_DATABASE)(
  "cover by plesso and the school's own types and criteria",
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let vice: { userId: string; client: Client };
    let viaRoma: string;
    let collina: string;
    const types: Record<string, string> = {};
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
    const disposal = (teacherId: string, type: string | null, note?: string) =>
      created(
        s.secretary.post('/staff-availability', {
          teacherId,
          weekday: 4,
          slot: 2,
          validFrom: '2026-09-01',
          ...(type ? { typeId: types[type] } : {}),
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
        s.secretary.post(`/classes/${s.otherClassId}/course`, {
          courseId: null,
          campusId: collina,
        }),
      );
      // The school takes the suggested types, renames one and adds its own.
      expect((await vice.client.post('/availability-types/suggested', {})).statusCode).toBe(201);
      for (const t of (await vice.client.get('/availability-types')).json()) types[t.name] = t.id;
      await created(
        vice.client.post(`/availability-types/${types.Potenziamento}`, {
          name: 'Potenziamento di matematica',
        }),
      );
      const [rossi] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
      await hour(rossi.id, 2);

      const pot = await teacher('Prof. Potenziamento');
      await post(pot.userId, s.classId, s.otherSubjectId);
      await disposal(pot.userId, 'Potenziamento', 'Gruppo di livello');
      const support = await teacher('Prof. Ora D');
      await post(support.userId, s.classId, s.otherSubjectId);
      await disposal(support.userId, 'Ora «D» del sostegno');
      const plain = await teacher('Prof. Disposizione');
      await post(plain.userId, s.classId, s.otherSubjectId);
      await disposal(plain.userId, 'A disposizione');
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

    it("takes the hours at disposal in the order of the school's types, naming the type", async () => {
      const { list } = await candidates();
      expect(list.slice(0, 3).map((c) => c.displayName)).toEqual([
        'Prof. Ora D',
        'Prof. Disposizione',
        'Prof. Potenziamento',
      ]);
      expect(list[2]).toMatchObject({
        availableType: { id: types.Potenziamento, name: 'Potenziamento di matematica' },
      });
      expect(list[2]?.reasons).toContain('available');
      const hours = (await s.secretary.get('/staff-availability?on=2026-11-05')).json();
      expect(hours).toContainEqual(
        expect.objectContaining({
          teacherName: 'Prof. Potenziamento',
          typeName: 'Potenziamento di matematica',
          note: 'Gruppo di livello',
        }),
      );
    });

    it('follows the school when it reorders its types or archives one', async () => {
      const ids = (await vice.client.get('/availability-types'))
        .json()
        .map((t: { id: string }) => t.id);
      const reordered = [
        types.Potenziamento,
        ...ids.filter((id: string) => id !== types.Potenziamento),
      ];
      expect(
        (await vice.client.post('/availability-types/order', { ids: reordered.slice(1) })).json(),
      ).toMatchObject({ error: { code: 'order_incomplete' } });
      await created(vice.client.post('/availability-types/order', { ids: reordered }));
      expect((await candidates()).list[0]?.displayName).toBe('Prof. Potenziamento');
      // Archived: the hour stays at disposal, as a plain one after every typed one.
      await created(vice.client.post(`/availability-types/${types.Potenziamento}/archive`, {}));
      const { list } = await candidates();
      expect(list.slice(0, 3).map((c) => c.displayName)).toEqual([
        'Prof. Ora D',
        'Prof. Disposizione',
        'Prof. Potenziamento',
      ]);
      expect(list[2]?.availableType).toBeNull();
      expect(
        (
          await s.secretary.post('/staff-availability', {
            teacherId: s.teacher.userId,
            weekday: 4,
            slot: 3,
            validFrom: '2026-09-01',
            typeId: types.Potenziamento,
          })
        ).json(),
      ).toMatchObject({ error: { code: 'availability_type_not_found' } });
    });

    it('ranks by the criteria the school chose, and only the presidenza changes them', async () => {
      const before = (await vice.client.get('/school/cover-settings')).json();
      expect(before.criteria).toContain('availability_type');
      expect(
        (await s.secretary.post('/school/cover-settings', { criteria: ['fewest_substitutions'] }))
          .statusCode,
      ).toBe(403);
      expect(
        (
          await vice.client.post('/school/cover-settings', {
            criteria: ['owes_hours', 'owes_hours'],
          })
        ).statusCode,
      ).toBe(400);
      // Who teaches in the class first: Prof. Due Sedi and the others in 4ª B before the rest.
      await created(vice.client.post('/school/cover-settings', { criteria: ['teaches_class'] }));
      expect((await vice.client.get('/school/cover-settings')).json()).toEqual({
        criteria: ['teaches_class'],
      });
      const { list } = await candidates();
      expect(list.findIndex((c) => c.displayName === 'Prof. Collina')).toBeGreaterThan(
        list.findIndex((c) => c.displayName === 'Prof. Due Sedi'),
      );
      await created(vice.client.post('/school/cover-settings', before));
    });

    it('shows one plesso with its teachers and those with no class; flags who teaches in two', async () => {
      const all = (await candidates()).list.map((c) => c.displayName);
      expect(all).toContain('Prof. Collina');
      const { board, list } = await candidates(`&campusId=${viaRoma}`);
      const names = list.map((c) => c.displayName);
      expect(names).not.toContain('Prof. Collina');
      expect(names).toContain('Prof. Senza Classi');
      expect(list.find((c) => c.displayName === 'Prof. Due Sedi')?.reasons).toContain(
        'check_campus',
      );
      expect(board.uncovered).toHaveLength(1);
      const hill = (await candidates(`&campusId=${collina}`)).board;
      expect(hill.uncovered).toEqual([]);
    });
  },
);
