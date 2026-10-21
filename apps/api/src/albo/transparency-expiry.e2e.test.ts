import { transparencyItems } from '@registro/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { addMember, created, type SchoolFixture, setUpSchool } from '../../test/school';

const codeOf = (schoolId: string) => `TEST${schoolId.slice(-8)}`;

/** Five years on (D.Lgs. 33/2013, art. 8), a content leaves the public pages. */
describe.skipIf(!HAS_TEST_DATABASE)('Amministrazione trasparente: expiry', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    const principal = await addMember(s, 'principal', 'Dirigente');
    await principal.client.post('/transparency/sections/defaults');
    const sections = (await s.secretary.get('/transparency/sections')).json();
    const sectionId = sections.find(
      (x: { slug: string }) => x.slug === 'bilanci/bilancio-preventivo-consuntivo',
    ).id;
    ids.old = await created(
      s.secretary.post('/transparency/items', { sectionId, title: 'Programma annuale 2019' }),
    );
    ids.current = await created(
      s.secretary.post('/transparency/items', { sectionId, title: 'Programma annuale 2026' }),
    );
    // Published in 2019 (written directly: the API dates contents with the time of publishing).
    await h.owner.db
      .update(transparencyItems)
      .set({ createdAt: new Date('2019-03-15T10:00:00Z') })
      .where(eq(transparencyItems.id, ids.old as string));
  });

  afterAll(async () => {
    await h?.close();
  });

  it('shows only the contents still within five years', async () => {
    const page = (
      await h.app.inject({
        method: 'GET',
        url: `/public/schools/${codeOf(s.schoolId)}/transparency`,
      })
    ).json();
    const shown = page.sections.flatMap((x: { items: { id: string }[] }) =>
      x.items.map((i) => i.id),
    );
    expect(shown).toContain(ids.current);
    expect(shown).not.toContain(ids.old);
  });
});
