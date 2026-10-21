import { transparencyItems } from '@registro/db';
import { newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startHarness } from '../../test/harness';
import { created, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK ALBO-5: togli lo skip e fallo passare.
// Data of Amministrazione trasparente stay published five years (D.Lgs. 33/2013, art. 8, c. 3,
// counted from 1 January of the year after the one in which the obligation arose): after that a
// content goes to the archive and leaves the public pages. The count is a parameter of the domain
// with a «Da verificare» entry in docs/decisions.md (some data have their own terms).
describe.skip('transparency data expire after five years (ALBO-5)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const ids: Record<string, string> = {};
  const code = () => `TEST${s.schoolId.slice(-8)}`;
  const anonymous = (url: string) => h.app.inject({ method: 'GET', url });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    await s.secretary.post('/transparency/sections/defaults');
    const sections = (await s.secretary.get('/transparency/sections')).json();
    const section = sections.find(
      (x: { slug: string }) => x.slug === 'bilanci/bilancio-preventivo-consuntivo',
    ).id;
    ids.section = section;
    ids.recent = await created(
      s.secretary.post('/transparency/items', {
        sectionId: section,
        title: 'Programma annuale 2026',
      }),
    );
    // Published in March 2019: five years from 1 January 2020 ended on 31 December 2024.
    ids.old = newId('transparencyItem');
    await h.owner.db.insert(transparencyItems).values({
      id: ids.old,
      schoolId: s.schoolId,
      sectionId: section,
      title: 'Programma annuale 2019',
      publishedBy: s.teacher.userId,
      createdAt: new Date('2019-03-01T10:00:00Z'),
    });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('keeps an expired content in the archive, out of the public page', async () => {
    const page = (await anonymous(`/public/schools/${code()}/transparency`)).json();
    const titles = page.sections.flatMap((x: { items: { title: string }[] }) =>
      x.items.map((i) => i.title),
    );
    expect(titles).toContain('Programma annuale 2026');
    expect(titles).not.toContain('Programma annuale 2019');
    const office = (await s.secretary.get(`/transparency/items?sectionId=${ids.section}`)).json();
    const status = (id: string) => office.find((i: { id: string }) => i.id === id)?.status;
    expect([status(ids.recent as string), status(ids.old as string)]).toEqual([
      'published',
      'archived',
    ]);
    // After the five years the data are no longer published (art. 8, c. 3, as amended by D.Lgs.
    // 97/2016: no public archive; they can be asked with the accesso civico).
    const all = JSON.stringify((await anonymous(`/public/schools/${code()}/transparency`)).json());
    expect(all).not.toContain(ids.old as string);
  });
});
