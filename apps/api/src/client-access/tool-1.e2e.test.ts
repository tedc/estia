import { randomBytes } from 'node:crypto';
import { auditLog } from '@registro/db';
import { pkceChallenge } from '@registro/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, error, type SchoolFixture, setUpSchool } from '../../test/school';

const REDIRECT = 'https://orario.example.it/collegato/';

/**
 * TOOL-1: the tool «Orario» connected by the office of the register reads the data of a year
 * and sends a timetable back as a draft; the register checks it with its own data and rules,
 * and the presidenza publishes it. A teacher cannot give the timetable scopes.
 */
describe.skipIf(!HAS_TEST_DATABASE)('the tool «Orario» with the register (TOOL-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: Awaited<ReturnType<typeof addMember>>;
  let clientId = '';
  let token = '';
  let mathId = '';

  const bearer = (method: 'GET' | 'POST', url: string, payload?: object) =>
    h.app.inject({
      method,
      url,
      headers: {
        authorization: `Bearer ${token}`,
        origin: 'https://orario.example.it',
        'content-type': 'application/json',
      },
      ...(payload ? { payload } : {}),
    });

  const authorize = (who: SchoolFixture['secretary'], verifier: string) =>
    who.post('/client-grants/authorize', {
      clientId,
      redirectUri: REDIRECT,
      scope: 'timetable.read timetable_proposals.write',
      codeChallenge: pkceChallenge(verifier),
      codeChallengeMethod: 'S256',
    });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente Neri');
    clientId = await created(
      principal.client.post('/api-clients', {
        name: 'Orario',
        redirectUris: [REDIRECT],
        scopes: ['timetable.read', 'timetable_proposals.write'],
      }),
    );
    mathId = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.classId,
        subjectId: s.otherSubjectId,
      }),
    );
    await created(
      s.secretary.post('/timetable-generator/settings', {
        schoolYearId: s.yearId,
        days: [1, 2, 3, 4, 5],
        morningSlots: 2,
        profile: 'liceo',
      }),
    );
    const planning = (
      await s.secretary.get(`/timetable-generator?schoolYearId=${s.yearId}`)
    ).json();
    for (const p of planning.posts as { teachingId: string }[])
      await created(
        s.secretary.post(`/timetable-generator/loads/${p.teachingId}`, {
          weeklyHours: p.teachingId === mathId ? 4 : 6,
        }),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('refuses the timetable scopes to a teacher, gives them to the office', async () => {
    const verifier = randomBytes(32).toString('base64url');
    expect(error(await authorize(s.teacher.client, verifier))).toEqual([
      403,
      'client_role_required',
    ]);
    const authorized = await authorize(s.secretary, verifier);
    expect(authorized.statusCode).toBe(201);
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
    token = exchanged.json().access_token;
  });

  it('reads the data of the latest year, as the register’s generator does', async () => {
    const res = await bearer('GET', '/client/timetable/planning');
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.schoolYearId).toBe(s.yearId);
    expect(body.problems).toEqual([]);
    expect(body.posts).toHaveLength(2);
    expect(body.classCampuses.map((c: { classGroupId: string }) => c.classGroupId)).toEqual([
      s.classId,
    ]);
  });

  it('sends a timetable that the register checks and keeps as a draft to publish', async () => {
    const planning = (await bearer('GET', '/client/timetable/planning')).json();
    const [art, math] = [
      planning.posts.find((p: { teachingId: string }) => p.teachingId !== mathId).teachingId,
      mathId,
    ];
    // Ten hours: art the first hour every day and the second on Monday, maths the others.
    const hours = [1, 2, 3, 4, 5].flatMap((day) => [
      { classGroupId: s.classId, teachingIds: [art], day, slot: 1 },
      { classGroupId: s.classId, teachingIds: [day === 1 ? art : math], day, slot: 2 },
    ]);
    const short = await bearer('POST', '/client/timetable/drafts', {
      schoolYearId: s.yearId,
      seed: 5,
      iterations: 1000,
      hours: hours.slice(1),
    });
    expect(error(short)).toEqual([422, 'draft_hours_invalid']);

    const sent = await bearer('POST', '/client/timetable/drafts', {
      schoolYearId: s.yearId,
      seed: 5,
      iterations: 1000,
      hours,
    });
    expect(sent.statusCode).toBe(201);
    const { id, ok } = sent.json();
    expect(ok).toBe(true);
    const draft = (await s.secretary.get(`/timetable-generator/drafts/${id}`)).json();
    expect(draft).toMatchObject({ status: 'done', ok: true, publishedFrom: null });
    // The register keeps the trace with the tool; only the presidenza publishes.
    const trace = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, 'client.timetable_draft.create'), eq(auditLog.targetId, id)));
    expect(trace).toHaveLength(1);
    expect(
      error(
        await s.secretary.post(`/timetable-generator/drafts/${id}/publish`, {
          validFrom: '2026-10-01',
        }),
      )[0],
    ).toBe(403);
  });
});
