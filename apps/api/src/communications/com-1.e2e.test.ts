import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK COM-1: togli lo skip e fallo passare
/**
 * `GET /me/communications?limit=&cursor=` answers `{ items, nextCursor }` (docs/rules/api-conventions.md),
 * newest first, with a cursor that stays right when new ones arrive. Without `limit` the answer
 * stays the plain array of today: existing clients (webapp, other tests) do not break.
 */
describe.skipIf(!HAS_TEST_DATABASE)('paginated communications (COM-1)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const published: string[] = [];

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    for (let i = 1; i <= 5; i++)
      published.push(
        await created(
          s.secretary.post('/communications', {
            title: `Comunicazione ${i}`,
            body: 'Testo di prova.',
            audience: { scope: 'school', roles: ['guardian'] },
          }),
        ),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  const page = async (query: string) =>
    (await s.parent.client.get(`/me/communications?${query}`)).json() as {
      items: { id: string }[];
      nextCursor: string | null;
    };

  it.skip('returns two pages without holes or duplicates, then no cursor', async () => {
    const first = await page('limit=3');
    expect(first.items).toHaveLength(3);
    expect(first.nextCursor).toEqual(expect.any(String));
    // One more arrives between the two calls: it does not shift the second page.
    await created(
      s.secretary.post('/communications', {
        title: 'Arrivata dopo',
        body: 'Testo di prova.',
        audience: { scope: 'school', roles: ['guardian'] },
      }),
    );
    const second = await page(`limit=3&cursor=${encodeURIComponent(first.nextCursor as string)}`);
    expect(second.items).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    const ids = [...first.items, ...second.items].map((c) => c.id);
    expect(new Set(ids).size).toBe(5);
    expect([...ids].sort()).toEqual([...published].sort());
  });

  it.skip('keeps the plain array without limit, and refuses a bad cursor or limit', async () => {
    const all = (await s.parent.client.get('/me/communications')).json();
    expect(Array.isArray(all)).toBe(true);
    expect(error(await s.parent.client.get('/me/communications?limit=3&cursor=rotto'))).toEqual([
      400,
      'invalid_cursor',
    ]);
    expect(error(await s.parent.client.get('/me/communications?limit=0'))).toEqual([
      400,
      'validation_failed',
    ]);
  });
});
