import { auditLog, drawerVersions } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { type Client, error, type SchoolFixture, setUpSchool } from '../../test/school';
import { lessonDeckFingerprint } from './lesson-deck-genre';

type Slide = Record<string, unknown> & { id: string };
type Deck = Record<string, unknown> & { slides: Slide[] };

/** An invented lesson on the Gothic: three slides, the second with an image chosen by the teacher. */
function deck(): Deck {
  return {
    format: 1,
    title: 'Il Gotico',
    thread: 'La luce come idea di Dio',
    kind: 'lesson',
    slides: [
      { id: 'g1', section: 'Apertura', title: 'Saint-Denis', text: 'L’abate Suger.' },
      {
        id: 'g2',
        title: 'La vetrata',
        text: 'Luce colorata.',
        images: [
          {
            source: 'commons',
            ref: 'Vetrata_inventata.jpg',
            caption: 'Una vetrata',
            pickedBy: 'teacher',
            licence: 'public_domain',
            basis: 'licence',
          },
        ],
      },
      { id: 'g3', title: 'L’arco acuto', text: 'Spinte verso l’alto.' },
    ],
  };
}

const slide = (d: Deck, id: string) => d.slides.find((s) => s.id === id) as Slide;

/**
 * The genre `lesson_deck` in the teacher's drawer (LEZ-6): validated, fingerprinted on the
 * canonical form, merged slide by slide when a save or a file starts from an older version,
 * conflicts answered with the fields to choose, a file in and out with `deckId` and `basedOn`.
 */
describe.skipIf(!HAS_TEST_DATABASE)('presentations in the drawer (LEZ-6), end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let teacher: Client;
  let deckId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    teacher = s.teacher.client;
  });

  afterAll(async () => {
    await h?.close();
  });

  const audit = (action: string, targetId: string) =>
    h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, action), eq(auditLog.targetId, targetId)));
  const save = (basedOn: number, content: Deck) =>
    teacher.post(`/drawer/items/${deckId}/versions`, { basedOn, content });
  const latest = async () => (await teacher.get(`/drawer/items/${deckId}/versions/latest`)).json();

  it('creates a presentation, validated, with the fingerprint of its canonical form', async () => {
    const response = await teacher.post('/drawer/items', {
      genre: 'lesson_deck',
      title: 'Il Gotico',
      folder: 'Terze/Gotico',
      content: deck(),
    });
    expect(response.statusCode).toBe(201);
    deckId = response.json().id;
    expect(deckId).toMatch(/^dwi_/);
    expect(response.json().versionId).toMatch(/^dwv_/);
    expect(response.json().sha256).toBe(lessonDeckFingerprint(deck()));
    const first = await latest();
    expect(first).toMatchObject({ version: 1, contentVersion: 1 });
    // Listed with the number of its slides (TOOL-49).
    const listed = (await teacher.get('/drawer/items?genre=lesson_deck')).json();
    expect(listed.items[0]).toMatchObject({ id: deckId, partCount: 3 });
    for (const bad of [
      { ...deck(), format: 2 },
      { ...deck(), slides: [{ id: 'g1' }, { id: 'g1' }] },
      { ...deck(), slides: [{ title: 'Senza id' }] },
    ])
      expect(
        error(
          await teacher.post('/drawer/items', { genre: 'lesson_deck', title: 'x', content: bad }),
        ),
      ).toEqual([400, 'drawer_content_invalid']);
  });

  it('says when a content is identical: line ends and empty fields do not count', async () => {
    const same = deck();
    same.summary = '';
    same.title = 'Il Gotico';
    slide(same, 'g1').hidden = false;
    slide(same, 'g3').text = 'Spinte verso l’alto.';
    const response = await save(1, { ...same, thread: 'La luce come idea di Dio' });
    expect(response.json()).toMatchObject({ version: 1, sameAsPrevious: true });
    const crlf = deck();
    slide(crlf, 'g1').text = 'L’abate Suger.';
    crlf.thread = 'La luce come idea di Dio';
    expect((await save(1, crlf)).json()).toMatchObject({ sameAsPrevious: true });
  });

  it('saves a new version on the latest, and merges a save on an older one by itself', async () => {
    const second = deck();
    slide(second, 'g1').text = 'L’abate Suger e la luce.';
    expect((await save(1, second)).json()).toMatchObject({ version: 2, mergedWith: null });
    // Another window was still on version 1 and changed another slide: merged, said so.
    const other = deck();
    slide(other, 'g3').text = 'Spinte verso l’alto, archi rampanti.';
    const merged = await save(1, other);
    expect(merged.statusCode).toBe(201);
    expect(merged.json()).toMatchObject({ version: 3, mergedWith: 2, sameAsPrevious: false });
    const content = (await latest()).content as Deck;
    expect(slide(content, 'g1').text).toBe('L’abate Suger e la luce.');
    expect(slide(content, 'g3').text).toBe('Spinte verso l’alto, archi rampanti.');
    const [line] = (await audit('drawer.version', deckId)).filter(
      (l) => (l.details as { version?: number }).version === 3,
    );
    expect(line?.details).toMatchObject({ basedOn: 1, mergedWith: 2, via: 'save' });
  });

  it('refuses a true conflict with the stable code and the fields to choose; nothing saved', async () => {
    const clash = deck();
    slide(clash, 'g1').text = 'Un’altra apertura.';
    const response = await save(1, clash);
    expect(error(response)).toEqual([409, 'drawer_version_conflict']);
    expect(response.json().error).toMatchObject({
      latest: 3,
      conflicts: [{ id: 'g1:text', slideId: 'g1', field: 'text', reason: 'both_changed' }],
    });
    expect((await latest()).version).toBe(3);
  });

  it('never drops an image chosen by the teacher', async () => {
    // An agent's file from version 3 removes the teacher's image while the teacher edits g1.
    const v3 = (await latest()).content as Deck;
    const mine = structuredClone(v3);
    slide(mine, 'g1').text = 'Apertura riscritta dal docente.';
    expect((await save(3, mine)).json()).toMatchObject({ version: 4 });
    const agent = structuredClone(v3);
    slide(agent, 'g2').images = [];
    const response = await save(3, agent);
    expect(error(response)).toEqual([409, 'drawer_version_conflict']);
    expect(response.json().error.conflicts).toEqual([
      { id: 'g2:images', slideId: 'g2', field: 'images', reason: 'teacher_image_removed' },
    ]);
    const content = (await latest()).content as Deck;
    expect(slide(content, 'g2').images).toHaveLength(1);
  });

  it('downloads a file with deckId and basedOn, and uploads it back as the next version', async () => {
    const download = await teacher.get(`/lesson-decks/${deckId}/file`);
    expect(download.statusCode).toBe(200);
    const file = download.json() as Deck;
    expect(file).toMatchObject({ format: 1, deckId, basedOn: 4 });
    // The same file again: identical, no new version.
    expect((await teacher.post('/lesson-decks/upload', { file })).json()).toMatchObject({
      created: false,
      version: 4,
      sameAsPrevious: true,
    });
    // Meanwhile the teacher saves version 5 online; the file (from 4) changes another slide.
    const online = structuredClone(file);
    slide(online, 'g3').title = 'L’arco a sesto acuto';
    expect((await save(4, online)).json()).toMatchObject({ version: 5 });
    const offline = structuredClone(file);
    offline.slides.push({ id: 'g4', title: 'Chartres', text: 'Una cattedrale.' });
    const uploaded = await teacher.post('/lesson-decks/upload', { file: offline });
    expect(uploaded.statusCode).toBe(201);
    expect(uploaded.json()).toMatchObject({ created: false, version: 6, mergedWith: 5 });
    const content = (await latest()).content as Deck;
    expect(content.slides.map((s) => s.id)).toEqual(['g1', 'g2', 'g3', 'g4']);
    expect(slide(content, 'g3').title).toBe('L’arco a sesto acuto');
    // Where the file came from is not content: the version keeps the deck only.
    expect(content).not.toHaveProperty('deckId');
    expect(content).not.toHaveProperty('basedOn');
    const [row] = await h.owner.db
      .select()
      .from(drawerVersions)
      .where(and(eq(drawerVersions.itemId, deckId), eq(drawerVersions.version, 6)));
    expect(row?.createdBy).toBe(s.teacher.userId);
    const [line] = (await audit('drawer.version', deckId)).filter(
      (l) => (l.details as { version?: number }).version === 6,
    );
    expect(line?.details).toMatchObject({ via: 'upload', basedOn: 4, mergedWith: 5 });
    expect(JSON.stringify(line?.details)).not.toContain('Chartres');
    // An older version of the file, on request.
    expect((await teacher.get(`/lesson-decks/${deckId}/file?version=2`)).json()).toMatchObject({
      basedOn: 2,
    });
  });

  it('says when a version goes back to an earlier content', async () => {
    const v1 = (await teacher.get(`/drawer/items/${deckId}/versions/1`)).json().content as Deck;
    expect((await save(6, v1)).json()).toMatchObject({ version: 7, identicalTo: 1 });
  });

  it('makes a file without deckId a new presentation of who uploads it', async () => {
    const response = await teacher.post('/lesson-decks/upload', {
      file: { ...deck(), title: 'Il Gotico (dal portatile)' },
      folder: 'Terze/Gotico',
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ created: true, version: 1 });
    const item = (await teacher.get(`/drawer/items/${response.json().id}`)).json();
    expect(item).toMatchObject({
      genre: 'lesson_deck',
      title: 'Il Gotico (dal portatile)',
      folder: 'Terze/Gotico',
    });
    expect(await audit('drawer.create', response.json().id)).toHaveLength(1);
  });

  it('refuses a file pointing at a colleague’s deck or without basedOn, and families', async () => {
    const file = { ...deck(), deckId, basedOn: 7 };
    expect(error(await s.otherTeacher.client.post('/lesson-decks/upload', { file }))).toEqual([
      404,
      'drawer_item_not_found',
    ]);
    expect(error(await s.otherTeacher.client.get(`/lesson-decks/${deckId}/file`))).toEqual([
      404,
      'drawer_item_not_found',
    ]);
    expect(
      error(await teacher.post('/lesson-decks/upload', { file: { ...deck(), deckId } })),
    ).toEqual([400, 'lesson_deck_based_on_missing']);
    expect(error(await s.parent.client.post('/lesson-decks/upload', { file: deck() }))).toEqual([
      403,
      'drawer_teachers_only',
    ]);
    expect(error(await s.parent.client.get(`/lesson-decks/${deckId}/file`))).toEqual([
      403,
      'drawer_teachers_only',
    ]);
  });
});
