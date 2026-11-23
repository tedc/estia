import type { Page, Route } from '@playwright/test';
import type { FakeDecks } from './fake-drawer';

/**
 * The register's API with the session of a teacher, answered inside the test (LEZ-7): who is
 * signed in (`/me/school`) and the drawer in memory. Nobody else listens on that address, so the
 * tool alone (no answer) stays alone. Invented data only.
 */
export async function fakeSession(
  page: Page,
  tool: string,
  api: string,
  drawer: FakeDecks,
): Promise<void> {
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
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/me/school')
      return json(route, {
        schoolId: 'sch_0000000000000000000a',
        userId: 'usr_0000000000000000000a',
        effectiveRoles: ['teacher'],
        schoolName: 'Istituto di prova',
        ministryCode: 'XXIS00000A',
      });
    const answer = drawer.answer(
      request.method(),
      url.pathname,
      Object.fromEntries(url.searchParams),
      (request.postDataJSON() ?? {}) as Record<string, unknown>,
    );
    if (answer) return json(route, answer.body, answer.status);
    return json(route, { error: { code: 'not_found', message: 'Non c’è.' } }, 404);
  });
}
