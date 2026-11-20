import { randomBytes } from 'node:crypto';
import { auditLog } from '@registro/db';
import { pkceChallenge } from '@registro/domain';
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

// A Thursday (ISO weekday 4).
const DAY = '2026-11-05';
const REDIRECT = 'https://supplenze.example.it/collegato/';
const SCOPES = 'substitutions.read substitution_proposals.write';

/**
 * TOOL-2: «Supplenze» outside the register reads the cover dashboard of a day with the access of
 * the vice-presidenza (OAuth 2 with PKCE, PRV-2): the same hours and candidates as the register,
 * no reasons of the absences, every reading audited. The presidenza may connect only this tool.
 */
describe.skipIf(!HAS_TEST_DATABASE)('«Supplenze» connected to the register (TOOL-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let vice: { userId: string; client: Client };
  const ids: Record<string, string> = {};

  const bearer = (url: string, token: string) =>
    h.app.inject({
      method: 'GET',
      url,
      headers: { authorization: `Bearer ${token}`, origin: 'https://supplenze.example.it' },
    });

  async function connect(who: Client, clientId: string, scope: string) {
    const verifier = randomBytes(32).toString('base64url');
    const authorized = await who.post('/client-grants/authorize', {
      clientId,
      redirectUri: REDIRECT,
      scope,
      codeChallenge: pkceChallenge(verifier),
      codeChallengeMethod: 'S256',
    });
    if (authorized.statusCode !== 201) return { authorized, token: '' };
    const exchanged = await h.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/json' },
      payload: {
        grant_type: 'authorization_code',
        code: authorized.json().code,
        redirect_uri: REDIRECT,
        client_id: clientId,
        code_verifier: verifier,
      },
    });
    expect(exchanged.statusCode).toBe(200);
    return { authorized, token: exchanged.json().access_token as string };
  }

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    vice = await addMember(s, 'vice_principal', 'Vicepreside');
    const atDisposal = await addMember(s, 'teacher', 'Prof. Disponibile');
    const teachings = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json();
    await created(
      s.secretary.post('/timetable-entries', {
        teachingId: teachings[0].id,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.secretary.post('/staff-availability', {
        teacherId: atDisposal.userId,
        weekday: 4,
        slot: 2,
        validFrom: '2026-09-01',
      }),
    );
    await created(
      s.secretary.post('/staff-absences', {
        userId: s.teacher.userId,
        kind: 'illness',
        startsOn: DAY,
        endsOn: DAY,
        note: 'Motivo che non deve uscire',
      }),
    );
    ids.supplenze = await created(
      principal.client.post('/api-clients', {
        name: 'Supplenze',
        redirectUris: [REDIRECT],
        scopes: SCOPES.split(' '),
      }),
    );
    ids.verifica = await created(
      principal.client.post('/api-clients', {
        name: 'Verifica',
        redirectUris: [REDIRECT],
        scopes: ['assessments.read'],
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets the vice-presidenza connect «Supplenze», never another tool', async () => {
    const other = await connect(vice.client, ids.verifica as string, 'assessments.read');
    expect(error(other.authorized)).toEqual([403, 'teaching_role_required']);
    const consent = await vice.client.get(
      `/api-clients/${ids.supplenze}/consent?redirectUri=${encodeURIComponent(REDIRECT)}&scope=${encodeURIComponent(SCOPES)}`,
    );
    expect(consent.json()).toMatchObject({ name: 'Supplenze', scopes: SCOPES.split(' ') });
    // A family never connects a tool.
    expect(
      error(
        await s.parent.client.get(
          `/api-clients/${ids.supplenze}/consent?redirectUri=${encodeURIComponent(REDIRECT)}`,
        ),
      ),
    ).toEqual([403, 'teaching_role_required']);
  });

  it('reads the same dashboard as the register, without the reasons, audited', async () => {
    const { token } = await connect(vice.client, ids.supplenze as string, SCOPES);
    const read = await bearer(`/client/cover?date=${DAY}`, token);
    expect(read.statusCode).toBe(200);
    const fromTool = read.json();
    const fromRegister = (await vice.client.get(`/cover/dashboard?date=${DAY}`)).json();
    expect(fromTool).toEqual(fromRegister);
    expect(fromTool.uncovered[0]).toMatchObject({ slot: 2, absentTeacherName: 'Prof. Rossi' });
    expect(fromTool.uncovered[0].candidates[0].displayName).toBe('Prof. Disponibile');
    expect(read.body).not.toContain('Motivo che non deve uscire');
    expect(read.body).not.toContain('illness');
    const trail = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'client.cover.read')));
    expect(trail).toHaveLength(1);
    expect(trail[0]?.actorId).toBe(vice.userId);
    expect(trail[0]?.details).toMatchObject({ date: DAY, clientId: ids.supplenze });
  });

  it('refuses a teacher who is not of the presidenza and a token without the scope', async () => {
    const teacher = await connect(s.teacher.client, ids.supplenze as string, SCOPES);
    expect(error(await bearer(`/client/cover?date=${DAY}`, teacher.token))).toEqual([
      403,
      'role_required',
    ]);
    const narrow = await connect(
      vice.client,
      ids.supplenze as string,
      'substitution_proposals.write',
    );
    expect(error(await bearer(`/client/cover?date=${DAY}`, narrow.token))).toEqual([
      403,
      'scope_required',
    ]);
    // The session cookie never opens the routes of the tools.
    expect(error(await vice.client.get(`/client/cover?date=${DAY}`))).toEqual([
      401,
      'client_token_required',
    ]);
  });
});
