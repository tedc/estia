import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient, generateClientTypes, type OpenApiDocument } from '@registro/client';
import { memberships } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createSchool,
  HAS_TEST_DATABASE,
  type Harness,
  passwordSession,
  startHarness,
  WEB_ORIGIN,
} from '../../test/harness';
import { createPasswordUser } from '../auth/accounts';

const PASSWORD = 'una-password-lunga-abbastanza';
const PATHS = join(__dirname, '../../../../packages/client/src/paths.ts');

/** A `fetch` that goes to the test API in memory, as a real one would go over HTTP. */
function injectFetch(h: Harness): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const response = await h.app.inject({
      method: (init?.method ?? 'GET') as 'GET',
      url: `${url.pathname}${url.search}`,
      headers: init?.headers as Record<string, string>,
      ...(init?.body === undefined ? {} : { payload: init.body as string }),
    });
    return new Response(response.statusCode === 204 ? null : response.rawPayload, {
      status: response.statusCode,
      headers: Object.entries(response.headers).flatMap(([name, value]) =>
        value === undefined ? [] : [[name, String(value)] as [string, string]],
      ),
    });
  }) as typeof fetch;
}

/** CLI-1: the client generated from /docs, used against the test API. */
describe.skipIf(!HAS_TEST_DATABASE)('generated TypeScript client, end to end', () => {
  let h: Harness;
  let schoolId: string;
  let cookie: string;

  beforeAll(async () => {
    h = await startHarness();
    schoolId = await createSchool(h, 'Istituto del client');
    const email = `${newId('user')}@example.test`;
    const userId = await createPasswordUser(h.auth.db, {
      email,
      displayName: 'Segreteria',
      password: PASSWORD,
    });
    await h.owner.db
      .insert(memberships)
      .values({ id: newId('membership'), schoolId, userId, role: 'secretary' });
    cookie = await passwordSession(h, email, PASSWORD);
  });

  afterAll(async () => {
    await h?.close();
  });

  const client = () =>
    createClient({
      baseUrl: 'http://registro.test',
      schoolId,
      headers: { cookie, origin: WEB_ORIGIN },
      fetch: injectFetch(h),
    });

  it('is generated from the document /docs serves', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/docs-json' });
    expect(response.statusCode).toBe(200);
    expect(generateClientTypes(response.json() as OpenApiDocument)).toBe(
      readFileSync(PATHS, 'utf8'),
    );
  });

  it('reads typed answers', async () => {
    const health = await createClient({
      baseUrl: 'http://registro.test',
      fetch: injectFetch(h),
    }).get('/health');
    expect(health.ok && health.data.status).toBe('ok');

    const me = await client().get('/me');
    expect(me.ok).toBe(true);
    if (!me.ok) return;
    expect(me.data.user.displayName).toBe('Segreteria');
    expect(me.data.schools.find((s) => s.schoolId === schoolId)?.roles).toContain('secretary');
  });

  it('sends typed bodies and returns the stable error codes', async () => {
    const year = await client().post('/school-years', {
      body: { label: '2026/27', startsOn: '2026-09-01', endsOn: '2027-08-31' },
    });
    expect(year).toMatchObject({ ok: true, status: 201 });

    const wrong = await client().post('/school-years', {
      body: { label: 'quest’anno', startsOn: '2026-09-01', endsOn: '2027-08-31' },
    });
    expect(wrong).toMatchObject({ ok: false, status: 400, error: { code: 'validation_failed' } });

    // Only the presidenza changes the school's parameters.
    const settings = await client().post('/school/register-settings', {
      body: { topicCorrectionDays: 3 },
    });
    expect(settings.ok).toBe(false);
    expect(settings.status).toBe(403);
    const read = await client().get('/school/register-settings');
    expect(read.ok && typeof read.data.topicCorrectionDays).toBe('number');
  });

  it('without a session the API answers with its error body', async () => {
    const anonymous = await createClient({
      baseUrl: 'http://registro.test',
      fetch: injectFetch(h),
    }).get('/me');
    expect(anonymous).toMatchObject({ ok: false, status: 401 });
    if (!anonymous.ok) expect(anonymous.error.code).not.toBe('');
  });
});
