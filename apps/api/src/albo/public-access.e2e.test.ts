import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness, WEB_ORIGIN } from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';

const SCHOOL_SITE = 'https://www.istituto-di-prova.example';

/** The public pages: read by the school's website from any origin, with a limit per address. */
describe.skipIf(!HAS_TEST_DATABASE)('public pages, CORS and rate limit', () => {
  let h: Harness;
  let s: SchoolFixture;
  let url: string;

  beforeAll(async () => {
    h = await startHarness({ env: { PUBLIC_RATE_LIMIT: '3' } });
    s = await setUpSchool(h);
    url = `/public/schools/TEST${s.schoolId.slice(-8)}/notices`;
  });

  afterAll(async () => {
    await h?.close();
  });

  it('is readable by the school website, without cookies', async () => {
    const preflight = await h.app.inject({
      method: 'OPTIONS',
      url,
      headers: { origin: SCHOOL_SITE, 'access-control-request-method': 'GET' },
    });
    expect(preflight.statusCode).toBeLessThan(300);
    expect(preflight.headers['access-control-allow-origin']).toBe('*');
    const response = await h.app.inject({ method: 'GET', url, headers: { origin: SCHOOL_SITE } });
    expect(response.statusCode).toBe(200);
    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('keeps the signed-in API to the webapp origin', async () => {
    const elsewhere = await h.app.inject({
      method: 'GET',
      url: '/me',
      headers: { origin: SCHOOL_SITE },
    });
    // The header names the webapp only: the browser refuses the answer to any other site.
    expect(elsewhere.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
    const webapp = await h.app.inject({
      method: 'GET',
      url: '/me',
      headers: { origin: WEB_ORIGIN },
    });
    expect(webapp.headers['access-control-allow-origin']).toBe(WEB_ORIGIN);
    expect(webapp.headers['access-control-allow-credentials']).toBe('true');
  });

  it('answers 429 beyond the limit per address, with the time to wait', async () => {
    // Two requests above, the limit is three a minute.
    const third = await h.app.inject({ method: 'GET', url });
    expect(third.statusCode).toBe(200);
    const fourth = await h.app.inject({ method: 'GET', url });
    expect(fourth.statusCode).toBe(429);
    expect(fourth.json().error.code).toBe('too_many_requests');
    expect(Number(fourth.headers['retry-after'])).toBeGreaterThan(0);
    // The same route written with an encoded letter is the same route, and the same counter.
    const encoded = await h.app.inject({
      method: 'GET',
      url: url.replace('/public/', '/%70ublic/'),
    });
    expect(encoded.statusCode).toBe(429);
    // The signed-in API is not limited by the public pages' counter.
    expect((await s.secretary.get('/me')).statusCode).toBe(200);
  });
});
