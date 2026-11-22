import { auditLog } from '@registro/db';
import { isoWeekday } from '@registro/domain';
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

// The sheet is of today: the timetable is written on today's weekday. «Vigilata da me» takes only
// hours of today, so the fixture's year 2026/27 must hold today (else the suite is skipped).
// On Sunday the sheet has no hours to cover, so the suite is skipped too (it failed every Sunday).
const TODAY = todayInItaly();
const IN_YEAR = TODAY >= '2026-09-15' && TODAY <= '2027-08-31';
const WEEKDAY = isoWeekday(TODAY);
const SCHOOL_DAY = WEEKDAY !== 7;

type SheetHour = {
  teachingId: string;
  className: string;
  room: string | null;
  slot: number;
  status: string;
  substituteName: string | null;
  supervision: { id: string; name: string; mine: boolean } | null;
};

/**
 * The day's cover sheet of the collaboratori scolastici (SUB-9). 4ª B in via Roma: Rossi (absent,
 * illness) in the 2nd hour, in the chemistry laboratory. 5ª A up the hill: Bianchi (absent) in the
 * 3rd. A collaboratrice in via Roma, one up the hill, a technical assistant.
 */
describe.skipIf(!HAS_TEST_DATABASE || !IN_YEAR || !SCHOOL_DAY)(
  'the day’s cover sheet of the ATA personnel',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let vice: { userId: string; client: Client };
    let custode: { userId: string; client: Client };
    let collinaCustode: { userId: string; client: Client };
    let tecnico: { userId: string; client: Client };
    let free: { userId: string; client: Client };
    let viaRoma: string;
    let collina: string;
    let rossiPost: string;
    let ministryCode: string;
    const sheetOf = async (who: Client, query = '') => {
      const response = await who.get(`/cover-sheet${query}`);
      expect(response.statusCode, response.body).toBe(200);
      return response.json();
    };
    const hourOf = (sheet: { hours: SheetHour[] }, className: string) =>
      sheet.hours.find((x) => x.className === className);
    const settings = (body: Record<string, unknown>) =>
      vice.client.post('/school/cover-sheet-settings', {
        profiles: ['school_assistant', 'dsga'],
        scope: 'campus',
        supervision: false,
        publicLinks: false,
        ...body,
      });
    const assistantIn = async (
      role: 'school_assistant' | 'technical_assistant',
      name: string,
      campusId: string,
    ) => {
      const member = await addMember(s, role, name);
      const members = (await s.secretary.get('/members')).json();
      const { membershipId } = members.find(
        (m: { userId: string; role: string }) => m.userId === member.userId && m.role === role,
      );
      await created(s.secretary.post(`/memberships/${membershipId}/campus`, { campusId }));
      return member;
    };
    const publicSheet = (code: string) =>
      h.app.inject({ method: 'GET', url: `/public/schools/${ministryCode}/cover-sheet/${code}` });

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      ministryCode = (await s.secretary.get('/me/school')).json().ministryCode;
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
      const lab = await created(
        s.secretary.post('/resources', {
          kind: 'lab',
          name: 'Laboratorio di chimica',
          campusId: viaRoma,
        }),
      );
      const [rossi] = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
      rossiPost = rossi.id;
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: rossiPost,
          weekday: WEEKDAY,
          slot: 2,
          validFrom: '2026-09-01',
          resourceId: lab,
        }),
      );
      const bianchiPost = await created(
        s.secretary.post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: s.otherTeacher.userId,
          classGroupId: s.otherClassId,
          subjectId: s.subjectId,
        }),
      );
      await created(
        s.secretary.post('/timetable-entries', {
          teachingId: bianchiPost,
          weekday: WEEKDAY,
          slot: 3,
          validFrom: '2026-09-01',
        }),
      );
      free = await addMember(s, 'teacher', 'Prof. Libero');
      for (const userId of [s.teacher.userId, s.otherTeacher.userId])
        await created(
          s.secretary.post('/staff-absences', {
            userId,
            kind: 'illness',
            startsOn: TODAY,
            endsOn: TODAY,
            note: 'Visita specialistica',
          }),
        );
      custode = await assistantIn('school_assistant', 'Sig.ra Custode', viaRoma);
      collinaCustode = await assistantIn('school_assistant', 'Sig. Collina', collina);
      tecnico = await assistantIn('technical_assistant', 'Tecnico di laboratorio', viaRoma);
    });

    afterAll(async () => {
      await h?.close();
    });

    it('shows the collaboratrice the sheet of her plesso, without reasons or other staff data', async () => {
      const sheet = await sheetOf(custode.client);
      expect(sheet.campus).toEqual({ id: viaRoma, name: 'Sede di via Roma' });
      expect(sheet.campuses).toEqual([{ id: viaRoma, name: 'Sede di via Roma' }]);
      expect(sheet.hours).toEqual([
        expect.objectContaining({
          className: '4ª B',
          slot: 2,
          room: 'Laboratorio di chimica',
          status: 'uncovered',
          substituteName: null,
          supervision: null,
        }),
      ]);
      // Never who is absent, why, the subject, the candidates.
      const text = JSON.stringify(sheet);
      for (const word of [
        'Rossi',
        'Bianchi',
        'illness',
        'Visita',
        'Storia',
        'candidates',
        'Libero',
      ])
        expect(text).not.toContain(word);
      expect(error(await custode.client.get(`/cover-sheet?campusId=${collina}`))).toEqual([
        403,
        'campus_not_allowed',
      ]);
      // The sheet of the day only: no other day's covers for the ATA profiles.
      expect(
        error(
          await custode.client.get(
            `/cover-sheet?date=${TODAY === '2026-09-15' ? '2026-09-16' : '2026-09-15'}`,
          ),
        ),
      ).toEqual([422, 'not_today']);
    });

    it('never lets her assign, resolve or read the dashboard', async () => {
      const hour = { teachingId: rossiPost, date: TODAY, slot: 2 };
      expect(
        error(await custode.client.post('/cover/assign', { ...hour, substituteId: free.userId })),
      ).toEqual([403, 'role_required']);
      expect(
        error(await custode.client.post('/cover/resolve', { ...hour, kind: 'late_entry' })),
      ).toEqual([403, 'role_required']);
      expect(error(await custode.client.get(`/cover/dashboard?date=${TODAY}`))).toEqual([
        403,
        'role_required',
      ]);
      expect(error(await custode.client.post('/cover-sheet/links', { campusId: viaRoma }))).toEqual(
        [403, 'role_required'],
      );
    });

    it('gives the sheet to the profiles and the scope the school chooses', async () => {
      expect(error(await tecnico.client.get('/cover-sheet'))).toEqual([403, 'role_required']);
      expect(error(await settings({ profiles: ['school_assistant', 'teacher'] }))).toEqual([
        400,
        'not_an_ata_profile',
      ]);
      expect(
        (await settings({ profiles: ['school_assistant', 'technical_assistant'], scope: 'school' }))
          .statusCode,
      ).toBe(201);
      const whole = await sheetOf(tecnico.client);
      expect(whole.campus).toBeNull();
      expect(whole.hours.map((x: SheetHour) => x.className).sort()).toEqual(['4ª B', '5ª A']);
      expect(whole.campuses).toHaveLength(2);
      expect((await settings({})).statusCode).toBe(201);
      expect((await vice.client.get('/school/cover-sheet-settings')).json()).toEqual({
        profiles: ['school_assistant', 'dsga'],
        scope: 'campus',
        supervision: false,
        publicLinks: false,
      });
    });

    it('lets her mark «classe vigilata da me», seen by the presidenza on the dashboard', async () => {
      const mark = { teachingId: rossiPost, date: TODAY, slot: 2 };
      expect(error(await custode.client.post('/cover-sheet/supervisions', mark))).toEqual([
        422,
        'supervision_off',
      ]);
      expect((await settings({ supervision: true })).statusCode).toBe(201);
      expect(error(await collinaCustode.client.post('/cover-sheet/supervisions', mark))).toEqual([
        403,
        'campus_not_allowed',
      ]);
      const id = await created(custode.client.post('/cover-sheet/supervisions', mark));
      expect(error(await custode.client.post('/cover-sheet/supervisions', mark))).toEqual([
        409,
        'already_supervised',
      ]);
      const sheet = await sheetOf(custode.client);
      expect(sheet.canSupervise).toBe(true);
      expect(hourOf(sheet, '4ª B')?.supervision).toMatchObject({
        id,
        name: 'Sig.ra Custode',
        mine: true,
      });
      const board = (await vice.client.get(`/cover/dashboard?date=${TODAY}`)).json();
      expect(
        board.uncovered.find((u: { className: string }) => u.className === '4ª B').supervision,
      ).toMatchObject({ id, name: 'Sig.ra Custode' });
      // Taken back by her, with a reason; another collaboratore may not.
      expect(
        error(
          await collinaCustode.client.post(`/cover-sheet/supervisions/${id}/cancel`, {
            reason: 'Non sono io',
          }),
        ),
      ).toEqual([403, 'role_required']);
      await created(
        custode.client.post(`/cover-sheet/supervisions/${id}/cancel`, {
          reason: 'Arriva il supplente',
        }),
      );
      expect(hourOf(await sheetOf(custode.client), '4ª B')?.supervision).toBeNull();
    });

    it('opens the sheet of a plesso from a link with a code the presidenza changes', async () => {
      expect(error(await vice.client.post('/cover-sheet/links', { campusId: viaRoma }))).toEqual([
        422,
        'public_links_off',
      ]);
      expect((await settings({ publicLinks: true })).statusCode).toBe(201);
      const first = (await vice.client.post('/cover-sheet/links', { campusId: viaRoma })).json();
      expect(first.code).toHaveLength(32);
      expect(first.path).toBe(`/scuole/${ministryCode}/supplenze#${first.code}`);
      const opened = await publicSheet(first.code);
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.headers['cache-control']).toBe('no-store');
      const sheet = opened.json();
      expect(sheet).toMatchObject({ campus: { id: viaRoma }, campuses: [], canSupervise: false });
      expect(sheet.hours.map((x: SheetHour) => x.className)).toEqual(['4ª B']);
      for (const word of ['Rossi', 'illness', 'Visita', 'Storia'])
        expect(opened.body).not.toContain(word);
      // Every opening in the audit log, as the system's; never the code.
      const rows = await h.owner.db
        .select()
        .from(auditLog)
        .where(
          and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'cover_sheet.public_open')),
        );
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ actorKind: 'system', actorId: null, targetId: first.id });
      const all = await h.owner.db.select().from(auditLog).where(eq(auditLog.schoolId, s.schoolId));
      expect(JSON.stringify(all)).not.toContain(first.code);
      const [listed] = (await vice.client.get('/cover-sheet/links')).json();
      expect(listed).toMatchObject({ id: first.id, campusName: 'Sede di via Roma' });
      expect(listed.lastOpenedAt).not.toBeNull();
      expect(JSON.stringify(listed)).not.toContain(first.code);

      // A new code: the old link stops working.
      const second = (await vice.client.post('/cover-sheet/links', { campusId: viaRoma })).json();
      expect(error(await publicSheet(first.code))).toEqual([404, 'cover_sheet_link_invalid']);
      expect((await publicSheet(second.code)).statusCode).toBe(200);
      expect(error(await publicSheet('troppo-corto'))).toEqual([400, 'validation_failed']);
      // Turned off by the school, no link works.
      expect((await settings({ publicLinks: false })).statusCode).toBe(201);
      expect(error(await publicSheet(second.code))).toEqual([404, 'cover_sheet_link_invalid']);
      expect((await settings({ publicLinks: true })).statusCode).toBe(201);
      await created(
        vice.client.post(`/cover-sheet/links/${second.id}/cancel`, { reason: 'Telefono perso' }),
      );
      expect(error(await publicSheet(second.code))).toEqual([404, 'cover_sheet_link_invalid']);
    });

    it('shows who comes to cover once the presidenza assigns the hour', async () => {
      // The previous test saved the settings again with the mark off.
      expect((await settings({ supervision: true })).statusCode).toBe(201);
      await created(
        vice.client.post('/cover/assign', {
          teachingId: rossiPost,
          date: TODAY,
          slot: 2,
          substituteId: free.userId,
        }),
      );
      expect(hourOf(await sheetOf(custode.client), '4ª B')).toMatchObject({
        status: 'covered',
        substituteName: 'Prof. Libero',
      });
      // Covered, the class needs no watching.
      expect(
        error(
          await custode.client.post('/cover-sheet/supervisions', {
            teachingId: rossiPost,
            date: TODAY,
            slot: 2,
          }),
        ),
      ).toEqual([422, 'hour_not_uncovered']);
    });
  },
);
