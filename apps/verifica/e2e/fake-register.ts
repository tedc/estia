import type { Page, Route } from '@playwright/test';
import type { FakeDrawer } from './fake-drawer';

/**
 * A register that answers only inside the test: the consent page sends straight back with a code
 * (as when the teacher presses «Consenti»), the API gives a token and an invented class. The
 * proposals the tool sends are kept for the test to check. Invented data only.
 */
export interface FakeRegister {
  proposals: unknown[];
  tokenRequests: unknown[];
}

const STUDENTS = [
  { id: 'stu_0000000000000000000a', givenName: 'Ada', familyName: 'Bianchi' },
  { id: 'stu_0000000000000000000b', givenName: 'Bruno', familyName: 'Verdi' },
  { id: 'stu_0000000000000000000c', givenName: 'Carla', familyName: 'Neri' },
];

export async function fakeRegister(
  page: Page,
  tool: string,
  api: string,
  web: string,
): Promise<FakeRegister> {
  const seen: FakeRegister = { proposals: [], tokenRequests: [] };
  const today = new Date().toISOString().slice(0, 10);

  await page.route(`${web}/**`, async (route) => {
    const url = new URL(route.request().url());
    const back = new URL(url.searchParams.get('redirect_uri') ?? `${tool}/collegato/`);
    back.searchParams.set('code', 'e2e-code');
    back.searchParams.set('state', url.searchParams.get('state') ?? '');
    await route.fulfill({ status: 302, headers: { location: back.toString() } });
  });

  const cors = {
    'access-control-allow-origin': tool,
    'access-control-allow-headers': 'authorization, content-type, accept, x-school-id',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({
      status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });

  await page.route(`${api}/**`, async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path === '/oauth/token') {
      seen.tokenRequests.push(request.postDataJSON());
      return json(route, {
        access_token: 'e2e-token',
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'assessments.read grade_proposals.write',
      });
    }
    if (request.headers().authorization !== 'Bearer e2e-token')
      return json(route, { code: 'invalid_token', message: 'Accesso scaduto.' }, 401);
    if (path === '/client/me')
      return json(route, {
        displayName: 'Prof.ssa Prova',
        schoolName: 'Istituto di prova',
        clientName: 'Verifica',
        scopes: ['assessments.read', 'grade_proposals.write'],
        expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
    if (path === '/client/grading')
      return json(route, {
        scale: { min: 1, max: 10, plusValue: 0.25, minusValue: 0.25 },
        keepPoints: true,
      });
    if (path === '/client/assessments')
      return json(route, [
        {
          id: 'ass_0000000000000000000a',
          classGroupId: 'cls_0000000000000000000a',
          className: '2ª B',
          studyGroupId: null,
          subjectId: 'sub_0000000000000000000a',
          subjectName: 'Scienze',
          date: today,
          kind: 'written',
          description: 'Il moto',
        },
      ]);
    if (path === '/client/assessments/ass_0000000000000000000a/students')
      return json(route, STUDENTS);
    if (path === '/client/assessments/ass_0000000000000000000a/grade-proposals') {
      seen.proposals.push(request.postDataJSON());
      return json(route, { ids: ['gpr_0000000000000000000a'] });
    }
    if (path === '/client/disconnect') return json(route, { id: 'cgr_1' });
    return json(route, { code: 'not_found', message: 'Non c’è.' }, 404);
  });
  return seen;
}

/**
 * The register as the tool sees it from inside (TOOL-3, TOOL-49): the session's routes, answered
 * with a cookie the browser would send (CORS with credentials), the agenda with one assessment,
 * the class, and the teacher's drawer in memory (e2e/fake-drawer.ts). Invented data only.
 */
export async function fakeSessionRegister(
  page: Page,
  tool: string,
  api: string,
  drawer: FakeDrawer,
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const cors = {
    'access-control-allow-origin': tool,
    'access-control-allow-credentials': 'true',
    'access-control-allow-headers': 'content-type, accept, x-school-id',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({
      status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  await page.route(`${api}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path === '/me/school')
      return json(route, {
        schoolId: 'sch_0000000000000000000a',
        userId: 'usr_0000000000000000000a',
        effectiveRoles: ['teacher'],
        schoolName: 'Istituto di prova',
        ministryCode: 'XXIS00000A',
      });
    if (path === '/classes') return json(route, [{ id: 'cls_0000000000000000000a', name: '2ª B' }]);
    if (path === '/subjects')
      return json(route, [{ id: 'sub_0000000000000000000a', name: 'Scienze' }]);
    if (path === '/school/grade-scale-settings')
      return json(route, { plusValue: 0.25, minusValue: 0.25 });
    if (path === '/me/agenda')
      return json(route, {
        from: today,
        to: today,
        assessments: [
          {
            id: 'ass_0000000000000000000a',
            classGroupId: 'cls_0000000000000000000a',
            subjectId: 'sub_0000000000000000000a',
            teacherId: 'usr_0000000000000000000a',
            date: today,
            kind: 'written',
            description: 'Il moto',
            studyGroupId: null,
            cancellation: null,
          },
        ],
        homework: [],
        assignments: [],
      });
    if (path === '/classes/cls_0000000000000000000a/enrollments')
      return json(
        route,
        STUDENTS.map((student) => ({ student })),
      );
    const answer = drawer.answer(
      request.method(),
      path,
      Object.fromEntries(url.searchParams),
      (request.postDataJSON() ?? {}) as Record<string, unknown>,
    );
    if (answer) return json(route, answer.body, answer.status);
    return json(route, { error: { code: 'not_found', message: 'Non c’è.' } }, 404);
  });
}
