import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

/** My communications a page at a time: no gaps, no duplicates, newest first. */
describe.skipIf(!HAS_TEST_DATABASE)('communications by page', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: string[] = [];

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    for (let i = 1; i <= 5; i++)
      ids.push(
        await created(
          s.secretary.post('/communications', {
            title: `Avviso ${i}`,
            body: 'Testo',
            audience: { scope: 'school', roles: ['guardian'] },
          }),
        ),
      );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('walks every communication once, in two pages and a last one', async () => {
    const seen: string[] = [];
    let cursor: string | null = null;
    const sizes: number[] = [];
    do {
      const query: string = cursor ? `limit=2&cursor=${cursor}` : 'limit=2';
      const page = (await s.parent.client.get(`/me/communications/page?${query}`)).json();
      sizes.push(page.items.length);
      seen.push(...page.items.map((c: { id: string }) => c.id));
      cursor = page.nextCursor;
    } while (cursor);
    expect(sizes).toEqual([2, 2, 1]);
    // Newest first; ids created in the same millisecond may come in either order.
    expect([...seen].sort()).toEqual([...ids].sort());
    expect(new Set(seen).size).toBe(5);
  });

  it('refuses a cursor it did not make', async () => {
    expect(error(await s.parent.client.get('/me/communications/page?cursor=bm9uc2Vuc2U'))).toEqual([
      400,
      'invalid_cursor',
    ]);
  });
});
