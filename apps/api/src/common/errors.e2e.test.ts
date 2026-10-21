import { ApiErrorSchema } from '@registro/contracts';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness, WEB_ORIGIN } from '../../test/harness';
import { type SchoolFixture, setUpSchool } from '../../test/school';

/** Every error, from a rule, a guard, the database or the HTTP layer, has one shape. */
describe.skipIf(!HAS_TEST_DATABASE)('error format, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  const expectApiError = (
    response: { statusCode: number; headers: Record<string, unknown>; json: () => unknown },
    status: number,
    code: string,
  ) => {
    expect(response.statusCode).toBe(status);
    const body = ApiErrorSchema.parse(response.json());
    expect(body.error.code).toBe(code);
    expect(body.error.requestId).toBeTruthy();
    expect(response.headers['x-request-id']).toBe(body.error.requestId);
  };

  it('400 for a body that fails validation', async () => {
    expectApiError(await s.secretary.post('/subjects', { name: 42 }), 400, 'validation_failed');
  });

  it('400 for a body that is not JSON', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/subjects',
      headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
      payload: '{"name":',
    });
    expectApiError(response, 400, 'invalid_body');
  });

  it('401 without a session', async () => {
    const response = await h.app.inject({ method: 'GET', url: '/me' });
    expectApiError(response, 401, 'not_signed_in');
  });

  it('403 for a role that may not act', async () => {
    expectApiError(
      await s.teacher.client.post('/subjects', { name: 'Latino' }),
      403,
      'role_required',
    );
  });

  it('404 for a route that does not exist', async () => {
    expectApiError(await s.secretary.get('/no-such-route'), 404, 'not_found');
  });

  it('409 for a duplicate the database refuses', async () => {
    const twice = { studentId: s.studentId, userId: s.parent.userId, relationship: 'mother' };
    expectApiError(await s.secretary.post('/guardianships', twice), 409, 'already_exists');
  });

  it('413 for a body over the limit', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/subjects',
      headers: { 'content-type': 'application/json', origin: WEB_ORIGIN },
      payload: JSON.stringify({ name: 'x'.repeat(2 * 1024 * 1024) }),
    });
    expectApiError(response, 413, 'body_too_large');
  });

  it('415 for a content type the API does not read', async () => {
    const response = await h.app.inject({
      method: 'POST',
      url: '/subjects',
      headers: { 'content-type': 'text/xml', origin: WEB_ORIGIN },
      payload: '<subject/>',
    });
    expectApiError(response, 415, 'unsupported_media_type');
  });
});
