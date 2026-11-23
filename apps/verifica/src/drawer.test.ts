import type { Client } from '@registro/client';
import { fillPath } from '@registro/client';
import { samplePaper } from '@registro/test-paper';
import { readDocument } from '@registro/tool-kit';
import { describe, expect, it } from 'vitest';
import { FakeDrawer } from '../e2e/fake-drawer';
import {
  filterPapers,
  foldersOf,
  hasWork,
  markOf,
  type PaperDescription,
  saveWork,
  sessionDrawer,
  storedContent,
} from './drawer';
import { assessmentFile } from './tool';
import { type AssessmentWork, emptyWork } from './work';

/** A client of the register that answers from the drawer in memory, as the API would. */
function sessionRegister(drawer = new FakeDrawer()) {
  const sent: { method: string; path: string }[] = [];
  const call =
    (method: string) =>
    async (
      template: string,
      init: { path?: Record<string, unknown>; query?: object; body?: unknown } = {},
    ) => {
      const path = fillPath(template, init.path ?? {});
      sent.push({ method, path });
      if (path === '/classes')
        return {
          ok: true,
          status: 200,
          data: [
            { id: 'cls_0000000000000000000b', name: '3ª A' },
            { id: 'cls_0000000000000000000a', name: '2ª B' },
          ],
        };
      const query = Object.fromEntries(
        Object.entries(init.query ?? {}).map(([k, v]) => [k, String(v)]),
      );
      const answer = drawer.answer(
        method.toUpperCase(),
        path,
        query,
        (init.body ?? {}) as Record<string, unknown>,
      );
      if (!answer) return { ok: false, status: 404, error: { code: 'not_found', message: '' } };
      return answer.status < 300
        ? { ok: true, status: answer.status, data: answer.body }
        : { ok: false, status: answer.status, ...(answer.body as object) };
    };
  const client = { get: call('get'), post: call('post') } as unknown as Client;
  return { drawer, client, gateway: sessionDrawer(client), sent };
}

const describeAs = (work: AssessmentWork, more: Partial<PaperDescription> = {}) => ({
  title: work.paper.header.title,
  folder: '',
  classGroupId: null,
  isTemplate: false,
  ...more,
});

const sample = (title = 'Verifica sul moto'): AssessmentWork => {
  const work = { ...emptyWork(7), paper: samplePaper() };
  work.paper.header.title = title;
  return work;
};

describe('the drawer inside the register (TOOL-49)', () => {
  it('lists the teacher’s tests with folder, class, exercises and the latest change', async () => {
    const { drawer, gateway } = sessionRegister();
    drawer.add({
      title: 'Frazioni',
      folder: 'Seconde/Frazioni',
      classGroupId: 'cls_0000000000000000000a',
      content: storedContent(sample('Frazioni')),
    });
    drawer.add({ title: 'Geometria', content: storedContent(emptyWork(3)) });
    const papers = await gateway.papers();
    expect(papers.map((p) => [p.title, p.folder, p.exercises, p.version])).toEqual([
      ['Geometria', null, 0, 1],
      ['Frazioni', 'Seconde/Frazioni', 7, 1],
    ]);
    expect(foldersOf(papers)).toEqual(['Seconde', 'Seconde/Frazioni']);
    const f = { words: '', folder: '', classGroupId: '' };
    expect(filterPapers(papers, { ...f, words: 'fràz' }).map((p) => p.title)).toEqual(['Frazioni']);
    expect(filterPapers(papers, { ...f, folder: 'Seconde' })).toHaveLength(1);
    expect(filterPapers(papers, { ...f, folder: '-' }).map((p) => p.title)).toEqual(['Geometria']);
    expect(
      filterPapers(papers, { ...f, classGroupId: 'cls_0000000000000000000a' }).map((p) => p.title),
    ).toEqual(['Frazioni']);
    expect((await gateway.classes()).map((c) => c.name)).toEqual(['2ª B', '3ª A']);
  });

  it('saves a new test, then a version on it; the same work makes no version', async () => {
    const { drawer, gateway } = sessionRegister();
    const work = sample();
    const first = await saveWork(gateway, work, describeAs(work, { folder: 'Seconde' }), null);
    expect(first).toMatchObject({ kind: 'saved', version: 1, created: true });
    if (first.kind !== 'saved') return;
    expect(drawer.items[0]).toMatchObject({ title: 'Verifica sul moto', folder: 'Seconde' });
    // The version keeps neither the time of the save nor the drawer item.
    expect(drawer.items[0]?.versions[0]?.content).not.toHaveProperty('savedAt');
    expect(drawer.items[0]?.versions[0]?.content).toMatchObject({ data: { drawer: null } });

    const known = describeAs(work, { folder: 'Seconde' });
    const based = { ...work, drawer: { itemId: first.id, basedOn: 1 } };
    const again = await saveWork(gateway, based, known, known);
    expect(again).toMatchObject({ kind: 'saved', version: 1, same: true });

    const changed = { ...based, paper: { ...based.paper, seed: 99 } };
    const second = await saveWork(gateway, changed, { ...known, title: 'Il moto' }, known);
    expect(second).toMatchObject({ kind: 'saved', version: 2, created: false, same: false });
    expect(drawer.items[0]?.title).toBe('Il moto');
    expect(drawer.items[0]?.versions).toHaveLength(2);
  });

  it('says a version saved meanwhile, never writes over it, and reopens the latest', async () => {
    const { drawer, gateway } = sessionRegister();
    const work = sample();
    const item = drawer.add({ title: 'Il moto', content: storedContent(work) });
    drawer.saveElsewhere(item.id, storedContent({ ...work, paper: { ...work.paper, seed: 5 } }));
    const mine = { ...work, drawer: { itemId: item.id, basedOn: 1 } };
    const outcome = await saveWork(gateway, mine, describeAs(work), describeAs(work));
    expect(outcome).toMatchObject({ kind: 'conflict' });
    if (outcome.kind === 'conflict') expect(outcome.message).toContain('versione 2');
    expect(item.versions).toHaveLength(2);
    // Reopened, the work is the latest version and points at it.
    const opened = await gateway.open(item.id);
    expect(opened.version).toBe(2);
    const read = readDocument(assessmentFile, opened.text);
    expect(read).toMatchObject({
      ok: true,
      document: { data: { drawer: { itemId: item.id, basedOn: 2 }, paper: { seed: 5 } } },
    });
    // Or saved as a new test: a new item, the other one untouched.
    const asNew = await saveWork(gateway, { ...mine, drawer: null }, describeAs(work), null);
    expect(asNew).toMatchObject({ kind: 'saved', created: true, version: 1 });
    expect(drawer.items).toHaveLength(2);
  });

  it('duplicates a test with a new seed, and makes a new test from a template', async () => {
    const { drawer, gateway } = sessionRegister();
    const template = drawer.add({
      title: 'Modello di verifica scritta',
      isTemplate: true,
      content: storedContent(sample('Modello di verifica scritta')),
    });
    const copy = await gateway.duplicate(template.id, 'Verifica del 3 dicembre');
    const opened = readDocument(assessmentFile, (await gateway.open(copy.id)).text);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    expect(opened.document.data.paper.seed).not.toBe(7);
    expect(opened.document.data.drawer).toEqual({ itemId: copy.id, basedOn: 1 });
    const papers = await gateway.papers();
    expect(papers.find((p) => p.id === copy.id)).toMatchObject({
      title: 'Verifica del 3 dicembre',
      isTemplate: false,
    });
    expect(papers.find((p) => p.id === template.id)).toMatchObject({ isTemplate: true });
    // A test marked as template, without a new version.
    await gateway.describe(copy.id, { isTemplate: true });
    expect(drawer.items.find((i) => i.id === copy.id)?.versions).toHaveLength(1);
    expect((await gateway.papers()).filter((p) => p.isTemplate)).toHaveLength(2);
  });

  it('withdraws with a reason, asking first when a version is an assessment’s paper', async () => {
    const { drawer, gateway } = sessionRegister();
    const item = drawer.add({ title: 'Il moto', content: storedContent(sample()) });
    await gateway.givePaper(item.id, 1, 'ass_0000000000000000000a');
    expect(item.given).toEqual([{ version: 1, assessmentId: 'ass_0000000000000000000a' }]);
    await expect(gateway.withdraw(item.id, 'Rifatta da capo', false)).rejects.toMatchObject({
      name: 'GivenPaperError',
    });
    await gateway.withdraw(item.id, 'Rifatta da capo', true);
    expect(item.withdrawn).toEqual({ reason: 'Rifatta da capo' });
    expect(await gateway.papers()).toEqual([]);
    // Never deleted: it is found again among the withdrawn ones, with its reason.
    const withdrawn = await gateway.papers(true);
    expect(withdrawn.map((p) => [p.id, p.withdrawal?.reason])).toEqual([
      [item.id, 'Rifatta da capo'],
    ]);
  });

  it('tells a work saved in the drawer from one with changes still to save', () => {
    const work = sample();
    expect(markOf(work)).toBe(markOf(structuredClone(work)));
    expect(markOf({ ...work, paper: { ...work.paper, seed: 8 } })).not.toBe(markOf(work));
    expect(hasWork(emptyWork())).toBe(false);
    expect(hasWork(work)).toBe(true);
  });
});
