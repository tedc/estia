import { randomBytes } from 'node:crypto';
import { pkceChallenge } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, type SchoolFixture, setUpSchool } from '../../test/school';

const VERIFICA = 'https://verifica.example.it/estia-verifica/collegato/';

type Tool = {
  kind: string;
  name: string;
  clientId: string | null;
  openUrl: string | null;
  mayConnect: boolean;
  scopes: string[];
  accesses: { grantId: string; state: string; scopes: string[] }[];
};

/**
 * The page «Strumenti» (TOOL-3): the tools of the repository whether the school registered them
 * or not, those the school added, where each opens and the teacher's own accesses to revoke.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the tools of the school (TOOL-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let verificaId = '';
  const tools = async (who: SchoolFixture['secretary']): Promise<Tool[]> => {
    const response = await who.get('/tools');
    expect(response.statusCode, response.body).toBe(200);
    return response.json();
  };

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lists the three tools of the register before the school registers any', async () => {
    const list = await tools(s.teacher.client);
    expect(list.map((t) => [t.kind, t.name, t.clientId, t.openUrl])).toEqual([
      ['assessment', 'Verifica', null, null],
      ['substitutions', 'Supplenze', null, null],
      ['timetable', 'Orario', null, null],
    ]);
    // A teacher connects «Verifica» and «Supplenze»; «Orario» is of the office.
    expect(list.map((t) => t.mayConnect)).toEqual([true, true, false]);
    expect((await tools(s.secretary)).find((t) => t.kind === 'timetable')?.mayConnect).toBe(true);
    // Families do not see the tools.
    expect((await s.parent.client.get('/tools')).statusCode).toBe(403);
  });

  it('shows where a registered tool opens and the teacher’s own access, to revoke', async () => {
    verificaId = await created(
      principal.client.post('/api-clients', {
        name: 'Verifica del liceo',
        redirectUris: [VERIFICA],
        scopes: ['assessments.read', 'grade_proposals.write'],
      }),
    );
    await created(
      principal.client.post('/api-clients', {
        name: 'Laboratorio di fisica',
        redirectUris: ['https://fisica.example.it/oauth'],
        scopes: ['assessments.read', 'timetable.read'],
      }),
    );
    const verifier = randomBytes(32).toString('base64url');
    const authorized = await s.teacher.client.post('/client-grants/authorize', {
      clientId: verificaId,
      redirectUri: VERIFICA,
      scope: 'assessments.read grade_proposals.write',
      codeChallenge: pkceChallenge(verifier),
      codeChallengeMethod: 'S256',
    });
    expect(authorized.statusCode, authorized.body).toBe(201);
    const exchanged = await h.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/json' },
      payload: {
        grant_type: 'authorization_code',
        code: authorized.json().code,
        redirect_uri: VERIFICA,
        client_id: verificaId,
        code_verifier: verifier,
      },
    });
    expect(exchanged.statusCode, exchanged.body).toBe(200);

    const list = await tools(s.teacher.client);
    expect(list.map((t) => [t.kind, t.name])).toEqual([
      ['assessment', 'Verifica del liceo'],
      ['substitutions', 'Supplenze'],
      ['timetable', 'Orario'],
      ['other', 'Laboratorio di fisica'],
    ]);
    const verifica = list[0];
    expect(verifica).toMatchObject({
      clientId: verificaId,
      openUrl: 'https://verifica.example.it/estia-verifica/',
      scopes: ['assessments.read', 'grade_proposals.write'],
    });
    expect(verifica?.accesses).toEqual([
      expect.objectContaining({
        state: 'live',
        scopes: ['assessments.read', 'grade_proposals.write'],
      }),
    ]);
    // Another teacher sees the tool, not the access of the colleague.
    expect((await tools(s.otherTeacher.client))[0]?.accesses).toEqual([]);

    const grantId = verifica?.accesses[0]?.grantId;
    const revoked = await s.teacher.client.post(`/client-grants/${grantId}/revoke`, {});
    expect(revoked.statusCode, revoked.body).toBe(201);
    expect((await tools(s.teacher.client))[0]?.accesses).toEqual([]);
  });
});
