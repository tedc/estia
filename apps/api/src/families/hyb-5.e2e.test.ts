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

// HYB-5. Three acts of the family on paper or in the register, as the school chooses
// (`/school/family-act-settings`, all `both` at first): the pickup delegation (the office records
// the signed form with who signed it), the standing permission (the family asks, the presidenza
// grants or refuses) and the early exit of the day (the family asks, the class or the presidenza
// accepts; the exit recorded under it cites it and is authorised as `guardian_request`).
describe.skipIf(!HAS_TEST_DATABASE)(
  'families: paper or register for delegations, permissions and exits (HYB-5)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let principal: { userId: string; client: Client };
    const today = todayInItaly();
    const settings = (body: Record<string, string>) =>
      principal.client.post('/school/family-act-settings', {
        pickupDelegation: 'both',
        standingPermission: 'both',
        earlyExit: 'both',
        earlyExitDeciders: 'class_teachers',
        ...body,
      });

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      principal = await addMember(s, 'principal', 'Dirigente');
    });

    afterAll(async () => {
      await h?.close();
    });

    it('takes both forms at first, and the family reads the choice', async () => {
      const both = {
        pickupDelegation: 'both',
        standingPermission: 'both',
        earlyExit: 'both',
        earlyExitDeciders: 'class_teachers',
      };
      expect((await s.secretary.get('/school/family-act-settings')).json()).toEqual(both);
      expect(
        (await s.parent.client.get(`/students/${s.studentId}/family-act-settings`)).json(),
      ).toEqual(both);
      expect(error(await s.secretary.post('/school/family-act-settings', both))).toEqual([
        403,
        'role_required',
      ]);
    });

    it('records a paper delegation with the guardian who signed it, cancelled with a reason', async () => {
      const form = {
        delegateName: 'Zia Inventata',
        identityDocument: 'CI AB1234567',
        validFrom: today,
        signedBy: s.parent.userId,
        signedOn: today,
      };
      const path = `/students/${s.studentId}/pickup-delegations/paper`;
      expect(error(await s.parent.client.post(path, form))).toEqual([403, 'role_required']);
      expect(error(await s.secretary.post(path, { ...form, signedBy: s.teacher.userId }))).toEqual([
        422,
        'signer_not_guardian',
      ]);
      const id = await created(s.secretary.post(path, form));
      const list = (
        await s.teacher.client.get(`/students/${s.studentId}/pickup-delegations`)
      ).json();
      expect(list.find((d: { id: string }) => d.id === id)).toMatchObject({
        paper: { signedBy: s.parent.userId, signedOn: today },
      });
      // The scan of the form with the copy of the document: the office attaches it, the class reads it.
      expect(
        error(
          await s.otherTeacher.client.get(`/attachments?ownerKind=pickup_delegation&ownerId=${id}`),
        )[0],
      ).toBe(403);
      expect(
        (
          await s.secretary.post(`/pickup-delegations/${id}/cancel`, {
            reason: 'Modulo registrato per errore',
          })
        ).statusCode,
      ).toBe(201);
    });

    it('follows the school: paper only refuses the register, register only refuses paper', async () => {
      expect((await settings({ pickupDelegation: 'paper' })).statusCode).toBe(201);
      expect(
        error(
          await s.parent.client.post(`/students/${s.studentId}/pickup-delegations`, {
            delegateName: 'Nonno Inventato',
            identityDocument: 'CI CD7654321',
            validFrom: today,
          }),
        ),
      ).toEqual([422, 'register_not_used']);
      expect((await settings({ pickupDelegation: 'register' })).statusCode).toBe(201);
      expect(
        error(
          await s.secretary.post(`/students/${s.studentId}/pickup-delegations/paper`, {
            delegateName: 'Nonno Inventato',
            identityDocument: 'CI CD7654321',
            validFrom: today,
            signedBy: s.parent.userId,
            signedOn: today,
          }),
        ),
      ).toEqual([422, 'paper_not_used']);
      expect((await settings({})).statusCode).toBe(201);
    });

    it('lets the family ask an early exit that the teacher accepts by recording it', async () => {
      const id = await created(
        s.parent.client.post(`/students/${s.studentId}/early-exit-requests`, {
          date: today,
          clockTime: '11:00',
          note: 'Visita medica',
        }),
      );
      expect(
        error(
          await s.parent.client.post(`/students/${s.studentId}/early-exit-requests`, {
            date: '2026-09-20',
            clockTime: '11:00',
          }),
        ),
      ).toEqual([422, 'date_past']);
      const day = (
        await s.teacher.client.get(`/classes/${s.classId}/early-exit-requests?date=${today}`)
      ).json();
      expect(day).toEqual([
        expect.objectContaining({
          id,
          state: 'pending',
          where: 'register',
          requestedBy: s.parent.userId,
        }),
      ]);
      const exitId = await created(
        s.teacher.client.post('/attendance-events', {
          studentId: s.studentId,
          date: today,
          kind: 'early_exit',
          minutes: 60,
          earlyExitRequestId: id,
          strict: true,
        }),
      );
      const [request] = (
        await s.parent.client.get(`/students/${s.studentId}/early-exit-requests`)
      ).json();
      expect(request).toMatchObject({
        id,
        state: 'granted',
        attendanceEventId: exitId,
        decision: { decision: 'granted', by: s.teacher.userId },
      });
      const events = (
        await s.teacher.client.get(`/classes/${s.classId}/attendance?from=${today}&to=${today}`)
      ).json();
      expect(events.find((e: { id: string }) => e.id === exitId)).toMatchObject({
        clockTime: '11:00',
        authorisation: { kind: 'guardian_request', by: s.parent.userId },
        earlyExitRequestId: id,
      });
    });

    it('records the libretto on paper, refused by the presidenza when the school says so', async () => {
      expect((await settings({ earlyExitDeciders: 'presidenza' })).statusCode).toBe(201);
      const id = await created(
        s.teacher.client.post(`/students/${s.studentId}/early-exit-requests`, {
          date: today,
          clockTime: '12:00',
          paper: { signedBy: s.parent.userId, signedOn: today },
        }),
      );
      expect(error(await s.teacher.client.post(`/early-exit-requests/${id}/accept`, {}))).toEqual([
        403,
        'may_not_decide',
      ]);
      expect(
        (
          await principal.client.post(`/early-exit-requests/${id}/refuse`, {
            reason: 'Serve il genitore di persona',
          })
        ).statusCode,
      ).toBe(201);
      expect(
        error(
          await s.teacher.client.post('/attendance-events', {
            studentId: s.studentId,
            date: today,
            kind: 'early_exit',
            minutes: 30,
            earlyExitRequestId: id,
          }),
        ),
      ).toEqual([422, 'request_refused']);
      expect((await settings({})).statusCode).toBe(201);
    });

    it('lets the family ask a standing permission that the presidenza grants', async () => {
      const ask = {
        kind: 'early_exit',
        weekdays: [5, 1],
        clockTime: '12:50',
        startsOn: today,
        endsOn: '2027-06-10',
        reason: 'Trasporto scolastico',
      };
      expect(
        error(
          await s.teacher.client.post(`/students/${s.studentId}/standing-permission-requests`, ask),
        ),
      ).toEqual([403, 'may_not_request']);
      const id = await created(
        s.parent.client.post(`/students/${s.studentId}/standing-permission-requests`, ask),
      );
      expect((await s.secretary.get('/standing-permission-requests')).json()).toEqual([
        expect.objectContaining({ id, state: 'pending', weekdays: [1, 5] }),
      ]);
      expect(
        error(await s.secretary.post(`/standing-permission-requests/${id}/grant`, {})),
      ).toEqual([403, 'role_required']);
      const permissionId = await created(
        principal.client.post(`/standing-permission-requests/${id}/grant`, {}),
      );
      expect(
        error(
          await principal.client.post(`/standing-permission-requests/${id}/refuse`, {
            reason: 'Ci ho ripensato',
          }),
        ),
      ).toEqual([422, 'already_decided']);
      const permissions = (
        await s.parent.client.get(`/students/${s.studentId}/standing-permissions`)
      ).json();
      expect(permissions.find((p: { id: string }) => p.id === permissionId)).toMatchObject({
        clockTime: '12:50',
        weekdays: [1, 5],
        grantedBy: principal.userId,
      });
      const [request] = (
        await s.parent.client.get(`/students/${s.studentId}/standing-permission-requests`)
      ).json();
      expect(request).toMatchObject({ state: 'granted', standingPermissionId: permissionId });
    });

    it('records a paper request of a standing permission, withdrawn while it waits', async () => {
      const id = await created(
        s.secretary.post(`/students/${s.studentId}/standing-permission-requests`, {
          kind: 'late_entry',
          weekdays: [3],
          clockTime: '08:20',
          startsOn: today,
          endsOn: '2027-06-10',
          reason: 'Corsa del treno',
          paper: { signedBy: s.parent.userId, signedOn: today },
        }),
      );
      expect(
        error(
          await s.otherTeacher.client.post(`/standing-permission-requests/${id}/cancel`, {
            reason: 'Non serve',
          }),
        ),
      ).toEqual([403, 'may_not_withdraw']);
      expect(
        (
          await s.parent.client.post(`/standing-permission-requests/${id}/cancel`, {
            reason: 'Non serve più',
          })
        ).statusCode,
      ).toBe(201);
      expect(
        error(await principal.client.post(`/standing-permission-requests/${id}/grant`, {})),
      ).toEqual([422, 'request_withdrawn']);
    });

    it('decides a request once even when two decisions come together', async () => {
      const id = await created(
        s.parent.client.post(`/students/${s.studentId}/standing-permission-requests`, {
          kind: 'late_entry',
          weekdays: [2],
          clockTime: '08:15',
          startsOn: today,
          endsOn: '2027-06-10',
          reason: 'Corsa dell’autobus',
        }),
      );
      const before = (
        await s.parent.client.get(`/students/${s.studentId}/standing-permissions`)
      ).json().length;
      const answers = await Promise.all([
        principal.client.post(`/standing-permission-requests/${id}/grant`, {}),
        principal.client.post(`/standing-permission-requests/${id}/grant`, {}),
      ]);
      expect(answers.map((a) => a.statusCode).sort()).toEqual([201, 422]);
      expect(error(answers.find((a) => a.statusCode === 422) as (typeof answers)[0])[1]).toBe(
        'already_decided',
      );
      // The losing grant rolled back with its permission: one permission for one request.
      expect(
        (await s.parent.client.get(`/students/${s.studentId}/standing-permissions`)).json(),
      ).toHaveLength(before + 1);
    });
  },
);
