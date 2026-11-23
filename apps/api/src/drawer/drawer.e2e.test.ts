import { auditLog, drawerItems } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';
import { addDays } from '../common/dates';

/** The file of «Verifica» (version 3) with an invented paper on fractions. */
function paperFile(title: string, seed = 11, corrections: unknown[] = []) {
  return {
    format: 'estia-tool',
    tool: 'assessment',
    version: 3,
    savedAt: '2026-11-22T09:00:00.000Z',
    data: {
      paper: {
        header: {
          title,
          school: '',
          subject: 'Matematica',
          className: '',
          date: '',
          studentLines: true,
          notes: '',
        },
        sections: [
          {
            id: 's1',
            title: 'Frazioni',
            instructions: '',
            exercises: [
              {
                id: 'e1',
                kind: 'open',
                prompt: 'Spiega che cos’è una frazione equivalente.',
                points: 4,
                omitInSimplified: false,
                simplifiedHint: '',
                lines: 5,
                space: 'lines',
                expected: '',
              },
            ],
          },
        ],
        layout: {
          font: 'arial',
          sizePt: 13,
          lineSpacing: 1.5,
          wideSpacing: true,
          showPoints: true,
        },
        seed,
      },
      grid: { kind: 'linear', pass: 60 },
      scale: { min: 1, max: 10, plusValue: 0.25, minusValue: 0.25 },
      corrections,
      drawer: null,
    },
  };
}

/**
 * The teacher's drawer (TOOL-48): created, saved in versions only added, listed with search and
 * folders, duplicated with a new seed, withdrawn with a reason, given as the paper of a planned
 * assessment (PRV-1). Only its teacher reads it; every write in `audit_log`.
 */
describe.skipIf(!HAS_TEST_DATABASE)("the teacher's drawer (TOOL-48), end to end", () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { client: Client };
  let teacher: Client;
  let itemId: string;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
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

  it('creates an item with its first version, in a folder, for a class', async () => {
    const response = await teacher.post('/drawer/items', {
      genre: 'test_paper',
      title: 'Verifica sulle frazioni',
      folder: ' Seconde / Frazioni ',
      classGroupId: s.classId,
      topics: ['Frazioni', 'frazioni', 'Equivalenza'],
      // An anonymous correction («Elaborato 1»): kept in the drawer, never given to the class.
      content: paperFile('Verifica sulle frazioni', 11, [{ number: 1, answers: [] }]),
    });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toMatchObject({ version: 1, sameAsPrevious: false });
    itemId = response.json().id;
    expect(itemId).toMatch(/^dwi_/);
    const item = (await teacher.get(`/drawer/items/${itemId}`)).json();
    expect(item).toMatchObject({
      genre: 'test_paper',
      folder: 'Seconde/Frazioni',
      classGroupId: s.classId,
      topics: ['Frazioni', 'Equivalenza'],
      isTemplate: false,
      latestVersion: 1,
      partCount: 1,
      withdrawal: null,
    });
    expect(item.versions).toHaveLength(1);
    expect(item.versions[0]).toMatchObject({ version: 1, contentVersion: 3, givenPapers: [] });
    const [line] = await audit('drawer.create', itemId);
    expect(line).toMatchObject({
      actorKind: 'human',
      details: { genre: 'test_paper', version: 1 },
    });
    // The audit keeps the fingerprint, never the content.
    expect(JSON.stringify(line?.details)).not.toContain('frazione equivalente');
  });

  it('refuses a content that is not a file of its genre, and genres not ready yet', async () => {
    const bad = await teacher.post('/drawer/items', {
      genre: 'test_paper',
      title: 'Rotta',
      content: { format: 'estia-tool', tool: 'timetable', version: 1, data: {} },
    });
    expect(error(bad)).toEqual([400, 'drawer_content_invalid']);
    const broken = paperFile('Rotta');
    (broken.data.paper as { sections: unknown }).sections = 'x';
    expect(
      error(
        await teacher.post('/drawer/items', {
          genre: 'test_paper',
          title: 'Rotta',
          content: broken,
        }),
      ),
    ).toEqual([400, 'drawer_content_invalid']);
    expect(
      error(
        await teacher.post('/drawer/items', {
          genre: 'note',
          title: 'Appunti sul Romanico',
          content: {},
        }),
      ),
    ).toEqual([422, 'drawer_genre_not_ready']);
    expect(
      error(await teacher.post('/drawer/items', { genre: 'game', title: 'Gioco', content: {} })),
    ).toEqual([400, 'validation_failed']);
  });

  it('saves a new version on the one it was based on, and refuses an old base', async () => {
    const second = await teacher.post(`/drawer/items/${itemId}/versions`, {
      basedOn: 1,
      content: paperFile('Verifica sulle frazioni (seconda stesura)'),
    });
    expect(second.statusCode).toBe(201);
    expect(second.json()).toMatchObject({ version: 2, sameAsPrevious: false });
    // Another window still on version 1: refused, nothing overwritten.
    const stale = await teacher.post(`/drawer/items/${itemId}/versions`, {
      basedOn: 1,
      content: paperFile('Stesura dell’altra finestra'),
    });
    expect(error(stale)).toEqual([409, 'drawer_version_conflict']);
    expect(stale.json().error.message).toContain('versione 2');
    expect(
      error(
        await teacher.post(`/drawer/items/${itemId}/versions`, {
          basedOn: 9,
          content: paperFile('x'),
        }),
      ),
    ).toEqual([400, 'drawer_version_unknown']);
    // The same content again makes no new version.
    const same = await teacher.post(`/drawer/items/${itemId}/versions`, {
      basedOn: 2,
      content: paperFile('Verifica sulle frazioni (seconda stesura)'),
    });
    expect(same.json()).toMatchObject({ version: 2, sameAsPrevious: true });
    expect(await audit('drawer.version', itemId)).toHaveLength(1);
  });

  it('opens the latest version or an earlier one, unchanged', async () => {
    const latest = (await teacher.get(`/drawer/items/${itemId}/versions/latest`)).json();
    expect(latest.version).toBe(2);
    expect(latest.content.data.paper.header.title).toBe(
      'Verifica sulle frazioni (seconda stesura)',
    );
    const first = (await teacher.get(`/drawer/items/${itemId}/versions/1`)).json();
    expect(first.content.data.paper.header.title).toBe('Verifica sulle frazioni');
    expect(first.content.data.corrections).toHaveLength(1);
    expect(error(await teacher.get(`/drawer/items/${itemId}/versions/7`))).toEqual([
      404,
      'drawer_version_not_found',
    ]);
  });

  it('changes the description without a new version', async () => {
    const response = await teacher.post(`/drawer/items/${itemId}/describe`, {
      isTemplate: true,
      topics: ['Frazioni'],
    });
    expect(response.statusCode).toBe(201);
    const item = (await teacher.get(`/drawer/items/${itemId}`)).json();
    expect(item).toMatchObject({ isTemplate: true, topics: ['Frazioni'], latestVersion: 2 });
    expect(await audit('drawer.describe', itemId)).toHaveLength(1);
  });

  it('duplicates an item: the same first version with a new seed', async () => {
    const copy = await teacher.post(`/drawer/items/${itemId}/duplicate`, {
      title: 'Frazioni, fila per il recupero',
    });
    expect(copy.statusCode).toBe(201);
    const copyId = copy.json().id;
    expect(copyId).not.toBe(itemId);
    const original = (await teacher.get(`/drawer/items/${itemId}/versions/latest`)).json();
    const duplicated = (await teacher.get(`/drawer/items/${copyId}/versions/latest`)).json();
    expect(duplicated.version).toBe(1);
    expect(duplicated.content.data.paper.sections).toEqual(original.content.data.paper.sections);
    expect(duplicated.content.data.paper.seed).not.toBe(original.content.data.paper.seed);
    const item = (await teacher.get(`/drawer/items/${copyId}`)).json();
    expect(item).toMatchObject({ title: 'Frazioni, fila per il recupero', isTemplate: false });
    expect(await audit('drawer.duplicate', copyId)).toHaveLength(1);
  });

  it('lists with search in the title, genre, folder, class, template and pages', async () => {
    await created(
      teacher.post('/drawer/items', {
        genre: 'test_paper',
        title: 'Verifica di geometria',
        folder: 'Terze',
        content: paperFile('Verifica di geometria'),
      }),
    );
    const list = async (query: string) => (await teacher.get(`/drawer/items?${query}`)).json();
    expect((await list('')).total).toBe(3);
    expect((await list('q=fraz')).items.map((i: { title: string }) => i.title).sort()).toEqual([
      'Frazioni, fila per il recupero',
      'Verifica sulle frazioni',
    ]);
    expect((await list('q=100%25')).total).toBe(0);
    expect((await list('folder=Seconde')).total).toBe(2);
    expect((await list('folder=Seconde/Frazioni')).total).toBe(2);
    expect((await list('folder=Second')).total).toBe(0);
    expect((await list(`classGroupId=${s.classId}`)).total).toBe(2);
    expect((await list('isTemplate=true')).items.map((i: { id: string }) => i.id)).toEqual([
      itemId,
    ]);
    expect((await list('genre=note')).total).toBe(0);
    // The number of exercises of the latest version, for the list of «Verifica» (TOOL-49).
    expect((await list('q=geometria')).items[0]).toMatchObject({ partCount: 1 });
    const page = await list('pageSize=2&page=2');
    expect(page).toMatchObject({ total: 3, page: 2, pageSize: 2 });
    expect(page.items).toHaveLength(1);
  });

  it('is read only by its teacher: not a colleague, the presidenza, families or another school', async () => {
    const colleague = s.otherTeacher.client;
    expect(error(await colleague.get(`/drawer/items/${itemId}`))).toEqual([
      404,
      'drawer_item_not_found',
    ]);
    expect((await colleague.get('/drawer/items')).json().total).toBe(0);
    expect(
      error(
        await colleague.post(`/drawer/items/${itemId}/versions`, {
          basedOn: 2,
          content: paperFile('x'),
        }),
      ),
    ).toEqual([404, 'drawer_item_not_found']);
    expect(
      error(await colleague.post(`/drawer/items/${itemId}/withdraw`, { reason: 'Non è mia' })),
    ).toEqual([404, 'drawer_item_not_found']);
    // The principal does not teach: no drawer at all, and no reading of the teachers' drawers.
    expect(error(await principal.client.get(`/drawer/items/${itemId}`))).toEqual([
      403,
      'drawer_teachers_only',
    ]);
    expect(
      error(
        await principal.client.post('/drawer/items', {
          genre: 'test_paper',
          title: 'x',
          content: paperFile('x'),
        }),
      ),
    ).toEqual([403, 'drawer_teachers_only']);
    expect(error(await s.parent.client.get('/drawer/items'))).toEqual([
      403,
      'drawer_teachers_only',
    ]);
    expect(error(await s.secretary.get('/drawer/items'))).toEqual([403, 'drawer_teachers_only']);
    expect(error(await other.teacher.client.get(`/drawer/items/${itemId}`))).toEqual([
      404,
      'drawer_item_not_found',
    ]);
  });

  it('gives a version as the paper of an assessment, which remembers it', async () => {
    const assessmentId = await created(
      teacher.post('/assessments', {
        classGroupId: s.classId,
        subjectId: s.subjectId,
        date: addDays(todayInItaly(), 3),
        kind: 'written',
        description: 'Frazioni',
      }),
    );
    const given = await teacher.post(`/drawer/items/${itemId}/versions/1/assessment-paper`, {
      assessmentId,
    });
    expect(given.statusCode).toBe(201);
    const { attachmentId } = given.json();
    const files = (
      await teacher.get(`/attachments?ownerKind=assessment&ownerId=${assessmentId}`)
    ).json();
    expect(files).toMatchObject([{ id: attachmentId, contentType: 'application/json' }]);
    // The family does not read it before the release (PRV-1).
    expect((await s.parent.client.get(`/attachments/${attachmentId}/content`)).statusCode).toBe(
      403,
    );
    // The paper without the drawer id and the corrections of the teacher.
    const paper = JSON.parse((await teacher.get(`/attachments/${attachmentId}/content`)).body);
    expect(paper).toMatchObject({
      tool: 'assessment',
      version: 3,
      data: { corrections: [], drawer: null },
    });
    expect(paper.data.paper.header.title).toBe('Verifica sulle frazioni');
    const item = (await teacher.get(`/drawer/items/${itemId}`)).json();
    expect(item.versions[0].givenPapers).toMatchObject([
      { assessmentId, attachmentId, withdrawn: false },
    ]);
    expect(item.versions[1].givenPapers).toEqual([]);
    expect(await audit('drawer.give_paper', itemId)).toHaveLength(1);
    // A colleague's assessment is not the teacher's to give a paper to.
    const colleagueAssessment = await created(
      s.secretary
        .post('/teachings', {
          schoolYearId: s.yearId,
          teacherId: s.otherTeacher.userId,
          classGroupId: s.classId,
          subjectId: s.otherSubjectId,
        })
        .then(() =>
          s.otherTeacher.client.post('/assessments', {
            classGroupId: s.classId,
            subjectId: s.otherSubjectId,
            date: addDays(todayInItaly(), 4),
            kind: 'written',
            description: 'Altro',
          }),
        ),
    );
    expect(
      (
        await teacher.post(`/drawer/items/${itemId}/versions/1/assessment-paper`, {
          assessmentId: colleagueAssessment,
        })
      ).statusCode,
    ).toBe(403);
  });

  it('withdraws with a reason, saying so when a version was given; stays readable', async () => {
    expect(
      error(await teacher.post(`/drawer/items/${itemId}/withdraw`, { reason: 'Non serve più' })),
    ).toEqual([422, 'drawer_item_given']);
    const withdrawn = await teacher.post(`/drawer/items/${itemId}/withdraw`, {
      reason: 'Non serve più',
      givenPapersAcknowledged: true,
    });
    expect(withdrawn.statusCode).toBe(201);
    expect((await teacher.get('/drawer/items')).json().total).toBe(2);
    const found = (await teacher.get('/drawer/items?withdrawn=true')).json();
    expect(found.items.map((i: { id: string }) => i.id)).toEqual([itemId]);
    const item = (await teacher.get(`/drawer/items/${itemId}`)).json();
    expect(item.withdrawal).toMatchObject({
      reason: 'Non serve più',
      cancelledBy: s.teacher.userId,
    });
    expect((await teacher.get(`/drawer/items/${itemId}/versions/2`)).statusCode).toBe(200);
    expect(
      error(
        await teacher.post(`/drawer/items/${itemId}/versions`, {
          basedOn: 2,
          content: paperFile('x'),
        }),
      ),
    ).toEqual([422, 'drawer_item_withdrawn']);
    expect(
      error(
        await teacher.post(`/drawer/items/${itemId}/withdraw`, {
          reason: 'Ancora',
          givenPapersAcknowledged: true,
        }),
      ),
    ).toEqual([422, 'drawer_item_withdrawn']);
    expect(await audit('drawer.withdraw', itemId)).toMatchObject([
      { details: { reason: 'Non serve più', givenPapers: 1 } },
    ]);
    // A withdrawn test can still be copied into a new one («Prove ritirate» › «Duplica»).
    const copy = await teacher.post(`/drawer/items/${itemId}/duplicate`, { title: 'Di nuovo' });
    expect(copy.statusCode).toBe(201);
    const copied = (await teacher.get(`/drawer/items/${copy.json().id}`)).json();
    expect([copied.title, copied.withdrawal]).toEqual(['Di nuovo', null]);
    // Never deleted.
    const [row] = await h.owner.db.select().from(drawerItems).where(eq(drawerItems.id, itemId));
    expect(row?.cancellationReason).toBe('Non serve più');
  });
});
