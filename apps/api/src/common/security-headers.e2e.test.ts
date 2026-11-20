import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';

/** The second defences of every answer (SEC-13) and what production keeps closed (SEC-17). */
describe.skipIf(!HAS_TEST_DATABASE)('security headers and closed doors', () => {
  describe('with the development configuration', () => {
    let h: Harness;
    let s: SchoolFixture;

    beforeAll(async () => {
      h = await startHarness();
      s = await setUpSchool(h);
    });

    afterAll(async () => {
      await h?.close();
    });

    it('sends nosniff, no framing, no referrer and a CSP that runs nothing on the JSON', async () => {
      for (const response of [
        await h.app.inject({ method: 'GET', url: '/me' }),
        await s.teacher.client.get('/me/school'),
      ]) {
        expect(response.headers).toMatchObject({
          'x-content-type-options': 'nosniff',
          'x-frame-options': 'DENY',
          'referrer-policy': 'no-referrer',
          'cache-control': 'no-store',
        });
        expect(response.headers['content-security-policy']).toMatch(
          /default-src 'none'; frame-ancestors 'none'/,
        );
      }
    });

    it('lets the public pages be cached, and Swagger run its own scripts', async () => {
      const page = await h.app.inject({
        method: 'GET',
        url: `/public/schools/TEST${s.schoolId.slice(-8)}/notices`,
      });
      expect(page.statusCode).toBe(200);
      expect(page.headers['cache-control']).not.toBe('no-store');
      expect(page.headers['x-content-type-options']).toBe('nosniff');
      const docs = await h.app.inject({ method: 'GET', url: '/docs' });
      expect(docs.statusCode).toBe(200);
      expect(docs.headers['content-security-policy']).toMatch(/script-src 'self'/);
      expect(docs.headers['content-security-policy']).toMatch(/frame-ancestors 'none'/);
    });

    it('tells the version and the database on /health', async () => {
      const health = (await h.app.inject({ method: 'GET', url: '/health' })).json();
      expect(health).toMatchObject({ status: 'ok', database: 'ok' });
      expect(health.version).toBeDefined();
    });
  });

  describe('with the doors closed', () => {
    let h: Harness;
    let s: SchoolFixture;

    beforeAll(async () => {
      h = await startHarness({
        env: { HEALTH_DETAILS: 'false', DOCS_PUBLIC: 'false', PEC_DRIVER: 'none' },
      });
      s = await setUpSchool(h);
    });

    afterAll(async () => {
      await h?.close();
    });

    it('answers /health with the status only', async () => {
      expect((await h.app.inject({ method: 'GET', url: '/health' })).json()).toEqual({
        status: 'ok',
      });
    });

    it('closes /docs and the OpenAPI document', async () => {
      for (const url of ['/docs', '/docs-json', '/%64ocs', '/%64ocs-json'])
        expect((await h.app.inject({ method: 'GET', url })).statusCode).toBe(404);
    });

    it('never protocols a PEC without a PEC: 503 pec_unavailable', async () => {
      expect(
        error(await s.secretary.post('/protocol/pec/fetch', { classId: newId('protocolClass') })),
      ).toEqual([503, 'pec_unavailable']);
    });
  });
});
