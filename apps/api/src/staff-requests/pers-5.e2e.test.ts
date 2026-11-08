import { auditLog, protocolEntries } from '@registro/db';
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

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date());
let DAY = addDays(today, 7);
while (isoWeekday(DAY) !== 4) DAY = addDays(DAY, 1);

// The principal delegates, in writing and with dates, the decision of the teachers' requests to
// the vice principal (vicario): `principal_delegations` (delegate, capability
// `staff_requests.decide_teachers`, from–to, protocol number optional; an act: revoked by
// cancellation) and `POST /principal-delegations`, by the principal only. While a delegation is in
// force the vicario decides like the principal (the response gains `decidedBy`; the audit says «per
// delega»); without one, or outside its dates, 403 `not_your_decision` as today.
// Permission tests that must stay green: apps/api/src/staff-requests/staff-requests.e2e.test.ts
// (`not_your_decision`, `own_request`), apps/api/src/me/staff-roles.e2e.test.ts (capabilities),
// apps/api/src/people/grant-roles.e2e.test.ts (`role_not_grantable`, no self-grant).
describe.skipIf(!HAS_TEST_DATABASE)(
  'personnel desk: the principal delegates to the vicario (PERS-5)',
  () => {
    let h: Harness;
    let s: SchoolFixture;
    let principal: { userId: string; client: Client };
    let vicario: { userId: string; client: Client };
    let collaborator: { userId: string; client: Client };
    let caretaker: { userId: string; client: Client };
    const submit = (who: { client: Client } = s.teacher) =>
      created(who.client.post('/staff-requests', { kind: 'holiday', startsOn: DAY, endsOn: DAY }));
    const decide = (id: string, who = vicario) =>
      who.client.post(`/staff-requests/${id}/decide`, { status: 'approved' });
    const inForce = () => ({
      delegateId: vicario.userId,
      capability: 'staff_requests.decide_teachers',
      startsOn: today,
      endsOn: addDays(today, 60),
    });

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
      principal = await addMember(s, 'principal', 'Dirigente Neri');
      vicario = await addMember(s, 'vice_principal', 'Prof. Vicario');
      collaborator = await addMember(s, 'ds_collaborator', 'Prof. Collaboratrice');
      caretaker = await addMember(s, 'school_assistant', 'Collaboratore Gallo');
    });

    afterAll(async () => {
      await h?.close();
    });

    it('does not let the vicario decide without a delegation', async () => {
      const id = await submit();
      expect(error(await decide(id))).toEqual([403, 'not_your_decision']);
      // His queue (the requests the school routes to him, CONF-1) does not hold it.
      const queue = (await vicario.client.get('/staff-requests/to-decide')).json();
      expect(queue.map((r: { id: string }) => r.id)).not.toContain(id);
      expect(error(await collaborator.client.get('/staff-requests/to-decide'))).toEqual([
        403,
        'role_required',
      ]);
    });

    it('is given by the principal only, with dates', async () => {
      const delegation = {
        ...inForce(),
        startsOn: addDays(today, -30),
        endsOn: addDays(today, -1),
      };
      expect(error(await vicario.client.post('/principal-delegations', delegation))).toEqual([
        403,
        'role_required',
      ]);
      expect(error(await s.secretary.post('/principal-delegations', delegation))).toEqual([
        403,
        'role_required',
      ]);
      // Expired yesterday: still not the vicario's decision.
      await created(principal.client.post('/principal-delegations', delegation));
      expect(error(await decide(await submit()))).toEqual([403, 'not_your_decision']);
    });

    it('goes only to the roles the school allows, with the protocol if it asks for it', async () => {
      const toCollaborator = { ...inForce(), delegateId: collaborator.userId };
      expect(error(await principal.client.post('/principal-delegations', toCollaborator))).toEqual([
        422,
        'delegate_not_eligible',
      ]);
      expect(
        error(
          await principal.client.post('/principal-delegations', {
            ...inForce(),
            delegateId: s.teacher.userId,
          }),
        ),
      ).toEqual([422, 'delegate_not_eligible']);
      expect(
        error(
          await vicario.client.post('/school/delegation-settings', {
            delegateRoles: ['vice_principal', 'ds_collaborator'],
            protocolRequired: true,
          }),
        ),
      ).toEqual([403, 'role_required']);
      await created(
        principal.client.post('/school/delegation-settings', {
          delegateRoles: ['vice_principal', 'ds_collaborator'],
          protocolRequired: true,
        }),
      );
      expect(error(await principal.client.post('/principal-delegations', toCollaborator))).toEqual([
        422,
        'protocol_required',
      ]);
      const given = await created(
        principal.client.post('/principal-delegations', {
          ...toCollaborator,
          protocolSignature: '0000042/2026',
        }),
      );
      await created(
        principal.client.post(`/principal-delegations/${given}/cancel`, {
          reason: 'Delega data per errore',
        }),
      );
      await created(
        principal.client.post('/school/delegation-settings', {
          delegateRoles: ['vice_principal'],
          protocolRequired: false,
        }),
      );
      expect((await s.teacher.client.get('/school/delegation-settings')).json()).toEqual({
        delegateRoles: ['vice_principal'],
        protocolRequired: false,
      });
    });

    it('lets the vicario decide while the delegation is in force', async () => {
      const delegationId = await created(
        principal.client.post('/principal-delegations', inForce()),
      );
      const id = await submit();
      const ata = await submit(caretaker);
      // His queue holds the teachers' requests waiting for the principal, not the ATA's.
      const queue = (await vicario.client.get('/staff-requests/to-decide')).json();
      expect(queue.map((r: { id: string }) => r.id)).toContain(id);
      expect(queue.map((r: { id: string }) => r.id)).not.toContain(ata);
      const decision = await decide(id);
      expect(decision.statusCode).toBe(201);
      expect(decision.json()).toMatchObject({
        decidedBy: vicario.userId,
        decisionGround: 'delegation',
        decisionDelegationId: delegationId,
      });
      const mine = (await s.teacher.client.get('/staff-requests/mine')).json();
      expect(mine.find((r: { id: string }) => r.id === id)).toMatchObject({
        status: 'approved',
        decidedBy: vicario.userId,
        decisionGround: 'delegation',
      });
      const [audit] = await h.owner.db
        .select()
        .from(auditLog)
        .where(
          and(
            eq(auditLog.schoolId, s.schoolId),
            eq(auditLog.action, 'staff_request.decide'),
            eq(auditLog.targetId, id),
          ),
        );
      expect(audit?.actorId).toBe(vicario.userId);
      expect(audit?.details).toMatchObject({ onBehalf: 'per delega', delegationId });
      const outgoing = await h.owner.db
        .select({ subject: protocolEntries.subject })
        .from(protocolEntries)
        .where(eq(protocolEntries.schoolId, s.schoolId));
      expect(outgoing.map((e) => e.subject)).toContainEqual(
        expect.stringContaining('per delega del dirigente scolastico'),
      );
      // Not the DSGA's power, nor his own request.
      expect(error(await decide(ata))).toEqual([403, 'not_your_decision']);
      expect(error(await decide(await submit(vicario)))).toEqual([403, 'not_your_decision']);
      // The principal keeps the power he delegated.
      await created(decide(await submit(), principal));
      const listed = (await principal.client.get('/principal-delegations')).json();
      expect(listed.find((d: { id: string }) => d.id === delegationId)).toMatchObject({
        inForce: true,
        delegateName: 'Prof. Vicario',
      });
    });

    it('stops on revocation, keeping what was decided', async () => {
      const [current] = (await principal.client.get('/principal-delegations'))
        .json()
        .filter((d: { inForce: boolean }) => d.inForce);
      expect(
        error(
          await vicario.client.post(`/principal-delegations/${current.id}/cancel`, {
            reason: 'Fine incarico',
          }),
        ),
      ).toEqual([403, 'role_required']);
      await created(
        principal.client.post(`/principal-delegations/${current.id}/cancel`, {
          reason: 'Rientro del dirigente',
        }),
      );
      expect(error(await decide(await submit()))).toEqual([403, 'not_your_decision']);
      expect(
        error(
          await principal.client.post(`/principal-delegations/${current.id}/cancel`, {
            reason: 'Di nuovo',
          }),
        ),
      ).toEqual([422, 'already_cancelled']);
    });
  },
);
