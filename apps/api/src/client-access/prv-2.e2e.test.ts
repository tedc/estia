import { randomBytes } from 'node:crypto';
import { auditLog, students } from '@registro/db';
import { pkceChallenge } from '@registro/domain';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const THURSDAY = '2026-10-22';
const REDIRECT = 'https://verifiche.example.it/registro';
// Values that appear nowhere else: if they leak, the search below finds them.
const POINTS = 17.75;
const MAX_POINTS = 23.25;

/**
 * PRV-2: the composer of `tools/verifiche` enters with the teacher's access (OAuth 2 code with
 * PKCE, public client registered by the school), reads the teacher's assessments and students,
 * sends proposed grades; the teacher confirms them in the register and only then they are
 * grades. Points never reach an endpoint of students or families.
 */
describe.skipIf(!HAS_TEST_DATABASE)('external tools and grade proposals (PRV-2)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let student: Awaited<ReturnType<typeof addMember>>;
  const ids: Record<string, string> = {};
  let token = '';

  const bearer = (method: 'GET' | 'POST', url: string, accessToken: string, payload?: object) =>
    h.app.inject({
      method,
      url,
      headers: {
        authorization: `Bearer ${accessToken}`,
        origin: 'https://verifiche.example.it',
        'content-type': 'application/json',
      },
      ...(payload ? { payload } : {}),
    });

  /** The whole dance of the tool: consent of the teacher, then the code for a token. */
  async function connect(): Promise<{ code: string; verifier: string; token: string }> {
    const verifier = randomBytes(32).toString('base64url');
    const authorized = await s.teacher.client.post('/client-grants/authorize', {
      clientId: ids.client,
      redirectUri: REDIRECT,
      scope: 'assessments.read grade_proposals.write',
      codeChallenge: pkceChallenge(verifier),
      codeChallengeMethod: 'S256',
    });
    expect(authorized.statusCode).toBe(201);
    const { code } = authorized.json();
    const exchanged = await exchange(code, verifier);
    expect(exchanged.statusCode).toBe(200);
    return { code, verifier, token: exchanged.json().access_token };
  }

  const exchange = (code: string, verifier: string, extra: Record<string, string> = {}) =>
    h.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/json' },
      payload: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT,
        client_id: ids.client,
        code_verifier: verifier,
        ...extra,
      },
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    student = await addMember(s, 'student', 'Giulia Verdi');
    await h.owner.db
      .update(students)
      .set({ userId: student.userId })
      .where(eq(students.id, s.studentId));
    ids.assessment = await created(
      s.teacher.client.post('/assessments', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: THURSDAY,
        kind: 'written',
        description: 'Verifica sul Rinascimento',
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('lets only the presidenza register a tool, with exact https addresses', async () => {
    const tool = {
      name: 'Verifiche',
      redirectUris: [REDIRECT],
      scopes: ['assessments.read', 'grade_proposals.write'],
    };
    expect(error(await s.teacher.client.post('/api-clients', tool))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(
        await principal.client.post('/api-clients', {
          ...tool,
          redirectUris: ['http://verifiche.example.it/'],
        }),
      ),
    ).toEqual([400, 'redirect_not_https']);
    ids.client = await created(principal.client.post('/api-clients', tool));
    const list = (await principal.client.get('/api-clients')).json();
    expect(list.map((c: { id: string }) => c.id)).toContain(ids.client);
  });

  it('shows the teacher what the tool asks, and refuses another address or scope', async () => {
    const consent = (query: string) =>
      s.teacher.client.get(`/api-clients/${ids.client}/consent?${query}`);
    const ok = await consent(`redirectUri=${encodeURIComponent(REDIRECT)}&scope=assessments.read`);
    expect(ok.json()).toEqual({
      clientId: ids.client,
      name: 'Verifiche',
      scopes: ['assessments.read'],
    });
    expect(
      error(await consent(`redirectUri=${encodeURIComponent('https://evil.example/cb')}`)),
    ).toEqual([400, 'redirect_not_registered']);
    expect(
      error(await consent(`redirectUri=${encodeURIComponent(REDIRECT)}&scope=attendance.read`)),
    ).toEqual([400, 'unknown_scope']);
    // Families and students do not connect tools.
    expect(
      error(
        await s.parent.client.get(`/api-clients/${ids.client}/consent?redirectUri=${REDIRECT}`),
      ),
    ).toEqual([403, 'teaching_role_required']);
  });

  it('gives a token only for the right verifier, address and client', async () => {
    const verifier = randomBytes(32).toString('base64url');
    const { code } = (
      await s.teacher.client.post('/client-grants/authorize', {
        clientId: ids.client,
        redirectUri: REDIRECT,
        codeChallenge: pkceChallenge(verifier),
        codeChallengeMethod: 'S256',
      })
    ).json();
    const other = randomBytes(32).toString('base64url');
    expect(error(await exchange(code, other))).toEqual([400, 'invalid_grant']);
    expect(
      error(await exchange(code, verifier, { redirect_uri: 'https://evil.example/cb' })),
    ).toEqual([400, 'invalid_grant']);
    // The standard form of RFC 6749 is accepted too.
    const form = await h.app.inject({
      method: 'POST',
      url: '/oauth/token',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT,
        client_id: ids.client as string,
        code_verifier: verifier,
      }).toString(),
    });
    expect(form.statusCode).toBe(200);
    expect(form.headers['cache-control']).toBe('no-store');
    const body = form.json();
    expect(body).toMatchObject({ token_type: 'Bearer', expires_in: 480 * 60 });
    expect(body.scope).toBe('assessments.read grade_proposals.write');
    token = body.access_token;
    // A form is refused anywhere else: another site cannot post one with the session cookie.
    const elsewhere = await h.app.inject({
      method: 'POST',
      url: '/api-clients',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: 'name=x',
    });
    expect(elsewhere.statusCode).toBe(415);
  });

  it('opens only the routes of the tool, and only with the token', async () => {
    expect(error(await s.teacher.client.get('/client/assessments'))).toEqual([
      401,
      'client_token_required',
    ]);
    expect(error(await bearer('GET', '/client/assessments', 'sch_x.y'))).toEqual([
      401,
      'invalid_token',
    ]);
    // The token is not a session: the rest of the register stays closed.
    expect(error(await bearer('GET', `/classes/${s.classId}/attendance`, token))).toEqual([
      401,
      'not_signed_in',
    ]);
    const assessments = (await bearer('GET', '/client/assessments', token)).json();
    expect(assessments).toEqual([
      expect.objectContaining({
        id: ids.assessment,
        className: '4ª B',
        subjectName: 'Storia dell’arte',
        date: THURSDAY,
      }),
    ]);
    const pupils = (
      await bearer('GET', `/client/assessments/${ids.assessment}/students`, token)
    ).json();
    expect(pupils).toEqual([{ id: s.studentId, givenName: 'Giulia', familyName: 'Verdi' }]);
  });

  it('tells the tool the school’s scale and whether points are kept (TOOL-4)', async () => {
    const grading = await bearer('GET', '/client/grading', token);
    expect(grading.statusCode).toBe(200);
    expect(grading.json()).toEqual({
      scale: { min: 1, max: 10, plusValue: 0.25, minusValue: 0.25 },
      keepPoints: expect.any(Boolean),
    });
  });

  it('takes proposals, not grades, for students of the assessment only', async () => {
    const url = `/client/assessments/${ids.assessment}/grade-proposals`;
    const other = await created(
      s.secretary.post('/students', {
        givenName: 'Luca',
        familyName: 'Neri',
        birthDate: '2010-01-01',
      }),
    );
    expect(
      error(await bearer('POST', url, token, { proposals: [{ studentId: other, written: '6' }] })),
    ).toEqual([422, 'student_not_in_assessment']);
    expect(
      error(
        await bearer('POST', url, token, {
          proposals: [{ studentId: s.studentId, written: '7+', points: POINTS }],
        }),
      ),
    ).toEqual([422, 'points_without_max']);
    const sent = await bearer('POST', url, token, {
      proposals: [
        {
          studentId: s.studentId,
          written: '7+',
          points: POINTS,
          maxPoints: MAX_POINTS,
          comment: 'Analisi precisa delle opere.',
        },
      ],
    });
    expect(sent.statusCode).toBe(201);
    ids.proposal = sent.json().ids[0];
    // Nothing is a grade yet.
    const grades = (await s.teacher.client.get(`/classes/${s.classId}/grades`)).json();
    expect(grades).toEqual([]);
  });

  it('shows the proposal with its points to the teacher and the presidenza only', async () => {
    const url = `/assessments/${ids.assessment}/grade-proposals`;
    const mine = (await s.teacher.client.get(url)).json();
    expect(mine).toEqual([
      expect.objectContaining({
        id: ids.proposal,
        written: '7+',
        points: POINTS,
        maxPoints: MAX_POINTS,
        state: 'pending',
        clientName: 'Verifiche',
      }),
    ]);
    expect((await principal.client.get(url)).statusCode).toBe(200);
    expect(error(await s.otherTeacher.client.get(url))).toEqual([403, 'proposals_not_visible']);
    expect(error(await s.parent.client.get(url))).toEqual([403, 'proposals_not_visible']);
    expect(error(await student.client.get(url))).toEqual([403, 'proposals_not_visible']);
    // The presidenza reads, the teacher decides.
    expect(error(await principal.client.post(`/grade-proposals/${ids.proposal}/confirm`))).toEqual([
      403,
      'not_your_assessment',
    ]);
  });

  it('makes a grade only when the teacher confirms, with the comment and without points', async () => {
    const confirmed = await s.teacher.client.post(
      `/assessments/${ids.assessment}/grade-proposals/confirm`,
      { proposalIds: [ids.proposal], weight: 2 },
    );
    expect(confirmed.statusCode).toBe(201);
    const [gradeId] = confirmed.json().gradeIds;
    const grades = (await s.teacher.client.get(`/classes/${s.classId}/grades`)).json();
    expect(grades).toEqual([
      expect.objectContaining({
        id: gradeId,
        written: '7+',
        kind: 'written',
        date: THURSDAY,
        comment: 'Analisi precisa delle opere.',
        weight: 2,
      }),
    ]);
    expect(
      error(await s.teacher.client.post(`/grade-proposals/${ids.proposal}/confirm`, {})),
    ).toEqual([422, 'proposal_confirmed']);
    // A second send of the tool does not become a second grade while the first stands.
    expect(
      error(
        await bearer('POST', `/client/assessments/${ids.assessment}/grade-proposals`, token, {
          proposals: [{ studentId: s.studentId, written: '8' }],
        }),
      ),
    ).toEqual([422, 'student_already_graded']);
    // From here it is an act like the others: cancelled, never deleted.
    await created(s.teacher.client.post(`/grades/${gradeId}/cancel`, { reason: 'Errore mio' }));
  });

  it('never shows points to students and families', async () => {
    const leaks = (body: string) =>
      [String(POINTS), String(MAX_POINTS), '"points"', '"maxPoints"'].filter((needle) =>
        body.includes(needle),
      );
    for (const person of [s.parent, student]) {
      for (const url of [
        `/students/${s.studentId}/overview`,
        `/classes/${s.classId}/agenda?from=${THURSDAY}&to=${THURSDAY}`,
        '/me/notifications',
        `/classes/${s.classId}/grades`,
      ]) {
        const response = await person.client.get(url);
        expect(leaks(response.body), `${url}: ${response.statusCode}`).toEqual([]);
      }
      expect(error(await person.client.get('/grade-proposals/pending'))).toEqual([200, undefined]);
      expect((await person.client.get('/grade-proposals/pending')).json()).toEqual([]);
    }
  });

  it('traces every call of the tool with the tool in audit_log', async () => {
    const rows = await h.owner.db
      .select({ action: auditLog.action, details: auditLog.details })
      .from(auditLog)
      .where(sql`${auditLog.details}->>'clientId' = ${ids.client}`);
    const actions = rows.map((r) => r.action);
    expect(actions).toEqual(
      expect.arrayContaining([
        'client_grant.token',
        'client.assessments.list',
        'client.assessment_students.list',
        'client.grade_proposals.create',
      ]),
    );
    // The trace says how many grades were proposed, never which grades or points.
    expect(JSON.stringify(rows)).not.toContain(String(POINTS));
  });

  it('says who the tool works for, and lets the tool disconnect itself (TOOL-0)', async () => {
    const own = await connect();
    const me = await bearer('GET', '/client/me', own.token);
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      clientName: 'Verifiche',
      scopes: ['assessments.read', 'grade_proposals.write'],
    });
    expect(me.json().schoolName).toBeTruthy();
    expect(Date.parse(me.json().expiresAt)).toBeGreaterThan(Date.now());
    const gone = await bearer('POST', '/client/disconnect', own.token, {});
    expect(gone.statusCode).toBe(200);
    expect(error(await bearer('GET', '/client/me', own.token))).toEqual([401, 'invalid_token']);
    const traces = await h.owner.db
      .select({ id: auditLog.id })
      .from(auditLog)
      .where(
        and(eq(auditLog.action, 'client_grant.disconnect'), eq(auditLog.actorId, s.teacher.userId)),
      );
    expect(traces).toHaveLength(1);
    // A tool registered for the timetable cannot be given the grades.
    const timetable = await created(
      principal.client.post('/api-clients', {
        name: 'Orario',
        redirectUris: ['https://orario.example.it/collegato'],
        scopes: ['timetable.read', 'timetable_proposals.write'],
      }),
    );
    expect(
      error(
        await s.teacher.client.get(
          `/api-clients/${timetable}/consent?redirectUri=${encodeURIComponent('https://orario.example.it/collegato')}&scope=assessments.read`,
        ),
      ),
    ).toEqual([400, 'scope_not_allowed']);
  });

  it('lets the teacher revoke the access, and closes it at once', async () => {
    const grants = (await s.teacher.client.get('/client-grants')).json();
    const live = grants.filter((g: { state: string }) => g.state === 'live');
    expect(live.length).toBeGreaterThan(0);
    expect(error(await s.otherTeacher.client.post(`/client-grants/${live[0].id}/revoke`))).toEqual([
      403,
      'not_your_grant',
    ]);
    for (const grant of live)
      await created(s.teacher.client.post(`/client-grants/${grant.id}/revoke`));
    expect(error(await bearer('GET', '/client/assessments', token))).toEqual([
      401,
      'invalid_token',
    ]);
  });

  it('revokes the access when a code is used twice', async () => {
    const first = await connect();
    expect(error(await exchange(first.code, first.verifier))).toEqual([400, 'invalid_grant']);
    expect(error(await bearer('GET', '/client/assessments', first.token))).toEqual([
      401,
      'invalid_token',
    ]);
  });

  it('keeps no points when the school chooses so, and lets the teacher discard', async () => {
    expect(
      error(
        await s.teacher.client.post('/school/client-access-settings', {
          tokenMinutes: 60,
          keepPoints: false,
        }),
      ),
    ).toEqual([403, 'role_required']);
    await created(
      principal.client.post('/school/client-access-settings', {
        tokenMinutes: 60,
        keepPoints: false,
      }),
    );
    expect((await principal.client.get('/school/client-access-settings')).json()).toEqual({
      tokenMinutes: 60,
      keepPoints: false,
    });
    const { token: next } = await connect();
    const sent = await bearer(
      'POST',
      `/client/assessments/${ids.assessment}/grade-proposals`,
      next,
      {
        proposals: [{ studentId: s.studentId, written: '8', points: 20, maxPoints: 24 }],
      },
    );
    const [proposalId] = sent.json().ids;
    const list = (
      await s.teacher.client.get(`/assessments/${ids.assessment}/grade-proposals`)
    ).json();
    expect(list.find((p: { id: string }) => p.id === proposalId)).toMatchObject({
      points: null,
      maxPoints: null,
      state: 'pending',
    });
    await created(
      s.teacher.client.post(`/grade-proposals/${proposalId}/discard`, {
        reason: 'Rivedo la prova',
      }),
    );
    // A cancelled assessment gives no grades: its proposals leave the list, and can be discarded.
    const again = await bearer(
      'POST',
      `/client/assessments/${ids.assessment}/grade-proposals`,
      next,
      { proposals: [{ studentId: s.studentId, written: '6' }] },
    );
    expect(again.statusCode).toBe(201);
    const [late] = again.json().ids;
    await created(
      s.teacher.client.post(`/assessments/${ids.assessment}/cancel`, { reason: 'Rinviata' }),
    );
    const pending = (await s.teacher.client.get('/grade-proposals/pending')).json();
    expect(pending.map((p: { id: string }) => p.id)).not.toContain(late);
    expect(error(await s.teacher.client.post(`/grade-proposals/${late}/confirm`, {}))).toEqual([
      422,
      'assessment_cancelled',
    ]);
    expect(
      error(
        await s.teacher.client.post(`/assessments/${ids.assessment}/grade-proposals/confirm`, {}),
      ),
    ).toEqual([422, 'assessment_cancelled']);
    await created(
      s.teacher.client.post(`/grade-proposals/${late}/discard`, { reason: 'Verifica annullata' }),
    );
    // An archived tool stops working at once.
    await created(principal.client.post(`/api-clients/${ids.client}/archive`));
    expect(error(await bearer('GET', '/client/assessments', next))).toEqual([401, 'invalid_token']);
  });
});
