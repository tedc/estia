import { createHash } from 'node:crypto';
import { attachments, publicNotices } from '@registro/db';
import { addDays, DEFAULT_TRANSPARENCY_SECTIONS, newId } from '@registro/domain';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSchool, HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import {
  addMember,
  type Client,
  created,
  error,
  type SchoolFixture,
  setUpSchool,
} from '../../test/school';
import { todayInItaly } from '../common/access';

const PDF = Buffer.from('%PDF-1.7\n1 0 obj << >> endobj\ntrailer\n%%EOF\n');
const OTHER_PDF = Buffer.from('%PDF-1.7\n2 0 obj << >> endobj\ntrailer\n%%EOF\n');
const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const codeOf = (schoolId: string) => `TEST${schoolId.slice(-8)}`;

/** Albo online and Amministrazione trasparente: publication, public pages, annulment. */
describe.skipIf(!HAS_TEST_DATABASE)('albo and transparency, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  let code: string;
  const ids: Record<string, string> = {};
  const today = todayInItaly();
  const year = Number(today.slice(0, 4));
  /** A request from anyone on the internet: no cookie, no school header. */
  const anonymous = (url: string) => h.app.inject({ method: 'GET', url });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    code = codeOf(s.schoolId);
    // An act whose period ended weeks ago: in the archive, from the dates alone.
    const from = addDays(today, -40);
    ids.archived = newId('publicNotice');
    await h.owner.db.insert(publicNotices).values({
      id: ids.archived,
      schoolId: s.schoolId,
      year: Number(from.slice(0, 4)),
      number: 1,
      registeredAt: new Date(`${from}T10:00:00Z`),
      publishedBy: principal.userId,
      kind: 'ranking',
      subject: 'Graduatoria di istituto del personale ATA',
      publishedFrom: from,
      publishedUntil: addDays(from, 14),
      documentSha256: sha256(OTHER_PDF),
    });
    ids.archivedFile = newId('attachment');
    await h.owner.db.insert(attachments).values({
      id: ids.archivedFile,
      schoolId: s.schoolId,
      ownerKind: 'public_notice',
      ownerId: ids.archived,
      filename: 'graduatoria.pdf',
      contentType: 'application/pdf',
      sizeBytes: OTHER_PDF.length,
      sha256: sha256(OTHER_PDF),
      storageKey: `${s.schoolId}/${ids.archivedFile}`,
      uploadedBy: principal.userId,
    });
  });

  afterAll(async () => {
    await h?.close();
  });

  it('publishes acts with the next number and a period of fifteen days by default', async () => {
    const decree = {
      kind: 'decree',
      subject: 'Decreto di nomina della commissione elettorale',
      documentSha256: sha256(PDF),
    };
    expect(error(await s.teacher.client.post('/albo/notices', decree))).toEqual([
      403,
      'albo_publish_required',
    ]);
    expect(
      error(await s.secretary.post('/albo/notices', { ...decree, publishedFrom: '2020-01-01' })),
    ).toEqual([422, 'publication_in_the_past']);
    expect(error(await s.secretary.post('/albo/notices', { ...decree, kind: 'memo' }))).toEqual([
      400,
      'validation_failed',
    ]);

    const responses = await Promise.all([
      s.secretary.post('/albo/notices', decree),
      s.secretary.post('/albo/notices', { kind: 'call', subject: 'Avviso di selezione', days: 30 }),
    ]);
    expect(responses.map((r) => r.statusCode)).toEqual([201, 201]);
    const sameYear = Number(addDays(today, -40).slice(0, 4)) === year;
    const numbers = responses.map((r) => r.json().number).sort();
    expect(numbers).toEqual(sameYear ? [2, 3] : [1, 2]);
    const first = responses[0]?.json();
    expect(first).toMatchObject({ publishedFrom: today, publishedUntil: addDays(today, 14) });
    expect(first.signature).toBe(`${first.number}/${year}`);
    expect(responses[1]?.json().publishedUntil).toBe(addDays(today, 29));
    ids.decree = first.id;
    ids.call = responses[1]?.json().id;

    ids.scheduled = await created(
      s.secretary.post('/albo/notices', {
        kind: 'other',
        subject: 'Avviso che sarà pubblicato domani',
        publishedFrom: addDays(today, 1),
      }),
    );
    const list = (await s.secretary.get('/albo/notices')).json();
    const status = (id: string) => list.find((n: { id: string }) => n.id === id)?.status;
    expect([
      status(ids.decree as string),
      status(ids.scheduled as string),
      status(ids.archived as string),
    ]).toEqual(['published', 'scheduled', 'archived']);
    expect(error(await s.teacher.client.get('/albo/notices'))).toEqual([
      403,
      'albo_access_required',
    ]);
  });

  it('attaches to an act only the declared document, never withdrawn', async () => {
    const query = `ownerKind=public_notice&ownerId=${ids.decree}&filename=decreto.pdf`;
    expect(error(await s.secretary.postBytes(`/attachments?${query}`, OTHER_PDF))).toEqual([
      422,
      'not_the_published_document',
    ]);
    expect(error(await s.teacher.client.postBytes(`/attachments?${query}`, PDF))).toEqual([
      403,
      'attachment_access_denied',
    ]);
    const upload = await s.secretary.postBytes(`/attachments?${query}`, PDF);
    expect(upload.statusCode).toBe(201);
    ids.decreeFile = upload.json().id;
    expect(error(await s.secretary.postBytes(`/attachments?${query}`, PDF))).toEqual([
      422,
      'notice_document_present',
    ]);
    expect(
      error(
        await s.secretary.post(`/attachments/${ids.decreeFile}/withdraw`, { reason: 'Errore' }),
      ),
    ).toEqual([422, 'published_document_kept']);
    const notice = (await s.secretary.get(`/albo/notices/${ids.decree}`)).json();
    expect(notice).toMatchObject({
      documentAttachmentId: ids.decreeFile,
      publishedByName: 'Segreteria',
    });
  });

  it('shows the public, without signing in, the acts in publication and the archive', async () => {
    const current = await anonymous(`/public/schools/${code}/notices`);
    expect(current.statusCode).toBe(200);
    const body = current.json();
    expect(body.school).toEqual({ name: 'Istituto di prova', ministryCode: code });
    expect(body.notices.map((n: { id: string }) => n.id).sort()).toEqual(
      [ids.decree, ids.call].sort(),
    );
    const decree = body.notices.find((n: { id: string }) => n.id === ids.decree);
    expect(decree).toMatchObject({ status: 'published', document: { id: ids.decreeFile } });
    // The fields of the act only: never who published it.
    expect(JSON.stringify(body)).not.toMatch(/Segreteria|publishedBy|usr_/);

    const archive = (await anonymous(`/public/schools/${code}/notices?view=archive`)).json();
    expect(archive.notices).toEqual([
      expect.objectContaining({
        id: ids.archived,
        status: 'archived',
        document: null,
        // Past its period, the subject (which may name people) leaves the public pages.
        subject: null,
      }),
    ]);

    const file = await anonymous(`/public/schools/${code}/files/${ids.decreeFile}`);
    expect(file.statusCode).toBe(200);
    expect(sha256(file.rawPayload)).toBe(sha256(PDF));
    expect(file.headers['content-type']).toBe('application/pdf');
    // After its period, the document of an act is no longer public.
    expect(error(await anonymous(`/public/schools/${code}/files/${ids.archivedFile}`))).toEqual([
      404,
      'file_not_public',
    ]);
    expect(error(await anonymous('/public/schools/NOPE0000/notices'))).toEqual([
      404,
      'school_not_found',
    ]);
  });

  it('is annulled by who answers for publication, and stays on the albo as annulled', async () => {
    expect(
      error(await s.secretary.post(`/albo/notices/${ids.decree}/cancel`, { reason: 'Errore' })),
    ).toEqual([403, 'albo_cancel_required']);
    await created(
      principal.client.post(`/albo/notices/${ids.decree}/cancel`, {
        reason: 'Sostituito dal decreto successivo',
      }),
    );
    expect(
      error(await principal.client.post(`/albo/notices/${ids.decree}/cancel`, { reason: 'Altro' })),
    ).toEqual([422, 'already_cancelled']);
    const current = (await anonymous(`/public/schools/${code}/notices`)).json();
    expect(current.notices.find((n: { id: string }) => n.id === ids.decree)).toMatchObject({
      status: 'cancelled',
      document: null,
      cancellationReason: 'Sostituito dal decreto successivo',
    });
    expect(error(await anonymous(`/public/schools/${code}/files/${ids.decreeFile}`))).toEqual([
      404,
      'file_not_public',
    ]);
  });

  it('keeps the sections of Amministrazione trasparente and publishes contents in them', async () => {
    expect(error(await s.secretary.post('/transparency/sections/defaults'))).toEqual([
      403,
      'albo_cancel_required',
    ]);
    expect((await principal.client.post('/transparency/sections/defaults')).json()).toEqual({
      added: DEFAULT_TRANSPARENCY_SECTIONS.length,
    });
    expect((await principal.client.post('/transparency/sections/defaults')).json()).toEqual({
      added: 0,
    });
    expect(
      error(
        await principal.client.post('/transparency/sections', {
          slug: 'nuova/sottosezione',
          title: 'Sottosezione',
        }),
      ),
    ).toEqual([422, 'parent_section_missing']);
    const sections = (await s.secretary.get('/transparency/sections')).json();
    const bilanci = sections.find((x: { slug: string }) => x.slug === 'bilanci').id;
    expect(
      error(
        await principal.client.post(`/transparency/sections/${bilanci}/retire`, {
          reason: 'Non serve',
        }),
      ),
    ).toEqual([422, 'section_has_children']);
    const section = sections.find(
      (x: { slug: string }) => x.slug === 'bilanci/bilancio-preventivo-consuntivo',
    ).id;

    expect(
      error(
        await s.teacher.client.post('/transparency/items', {
          sectionId: section,
          title: 'Bilancio',
        }),
      ),
    ).toEqual([403, 'albo_publish_required']);
    ids.item = await created(
      s.secretary.post('/transparency/items', {
        sectionId: section,
        title: 'Programma annuale 2026',
        url: 'https://example.test/programma-2026',
      }),
    );
    const upload = await s.secretary.postBytes(
      `/attachments?ownerKind=transparency_item&ownerId=${ids.item}&filename=programma.pdf`,
      PDF,
    );
    expect(upload.statusCode).toBe(201);
    ids.itemFile = upload.json().id;
    expect((await anonymous(`/public/schools/${code}/files/${ids.itemFile}`)).statusCode).toBe(200);

    ids.newer = await created(
      s.secretary.post('/transparency/items', {
        sectionId: section,
        title: 'Programma annuale 2026, variato',
        body: 'Variazione approvata dal consiglio di istituto.',
        replacesId: ids.item,
      }),
    );
    expect(
      error(
        await s.secretary.post('/transparency/items', {
          sectionId: section,
          title: 'Altro',
          replacesId: ids.item,
        }),
      ),
    ).toEqual([422, 'not_current']);

    const page = (await anonymous(`/public/schools/${code}/transparency`)).json();
    const shown = page.sections.find(
      (x: { slug: string }) => x.slug === 'bilanci/bilancio-preventivo-consuntivo',
    );
    expect(shown).toMatchObject({
      parentSlug: 'bilanci',
      title: 'Bilancio preventivo e consuntivo',
    });
    expect(shown.items).toEqual([
      expect.objectContaining({
        id: ids.newer,
        body: 'Variazione approvata dal consiglio di istituto.',
      }),
    ]);
    expect(JSON.stringify(page)).not.toMatch(/Segreteria|usr_/);
    const newerFile = await s.secretary.postBytes(
      `/attachments?ownerKind=transparency_item&ownerId=${ids.newer}&filename=variazione.pdf`,
      OTHER_PDF,
    );
    ids.newerFile = newerFile.json().id;
    expect((await anonymous(`/public/schools/${code}/files/${ids.newerFile}`)).statusCode).toBe(
      200,
    );
    // A replaced content leaves the public page, and its files with it.
    expect(error(await anonymous(`/public/schools/${code}/files/${ids.itemFile}`))).toEqual([
      404,
      'file_not_public',
    ]);
    const internal = (await s.secretary.get(`/transparency/items?sectionId=${section}`)).json();
    expect(internal.find((i: { id: string }) => i.id === ids.item).replacedById).toBe(ids.newer);
  });

  it("shows nothing of a school through another school's code", async () => {
    const other = await createSchool(h, 'Altra scuola');
    const page = (await anonymous(`/public/schools/${codeOf(other)}/notices`)).json();
    expect(page).toMatchObject({ school: { name: 'Altra scuola' }, notices: [] });
    const archive = (
      await anonymous(`/public/schools/${codeOf(other)}/notices?view=archive`)
    ).json();
    expect(archive.notices).toEqual([]);
    expect(
      (await anonymous(`/public/schools/${codeOf(other)}/transparency`)).json().sections,
    ).toEqual([]);
    // A public file of school A is not reachable through school B.
    expect(
      error(await anonymous(`/public/schools/${codeOf(other)}/files/${ids.newerFile}`)),
    ).toEqual([404, 'file_not_public']);
  });

  it('publishes a protocolled document with its registered file, without uploading it again', async () => {
    await principal.client.post('/protocol/classes/defaults');
    const classes = (await s.secretary.get('/protocol/classes')).json();
    const classId = classes.find((c: { code: string }) => c.code === 'I.1')?.id ?? classes[0].id;
    const DOC = Buffer.from('%PDF-1.7\n3 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const entry = await s.secretary.post('/protocol/entries', {
      direction: 'outgoing',
      correspondent: 'Albo online',
      subject: 'Bando per la selezione di esperti esterni',
      classId,
      documentSha256: sha256(DOC),
    });
    expect(entry.statusCode).toBe(201);
    const file = await s.secretary.postBytes(
      `/attachments?ownerKind=protocol_entry&ownerId=${entry.json().id}&filename=bando.pdf`,
      DOC,
    );
    expect(file.statusCode).toBe(201);
    const published = await s.secretary.post('/albo/notices', {
      kind: 'call',
      subject: 'Bando per la selezione di esperti esterni',
      protocolEntryId: entry.json().id,
    });
    expect(published.statusCode).toBe(201);
    const notice = (await s.secretary.get(`/albo/notices/${published.json().id}`)).json();
    expect(notice.documentSha256).toBe(sha256(DOC));
    expect(notice.documentAttachmentId).toBeTruthy();
    const download = await anonymous(
      `/public/schools/${code}/files/${notice.documentAttachmentId}`,
    );
    expect(download.statusCode).toBe(200);
    expect(sha256(download.rawPayload)).toBe(sha256(DOC));
  });

  it('publishes the redacted version, keeps the original for the office', async () => {
    const REDACTED = Buffer.from('%PDF-1.7\n7 0 obj << >> endobj\ntrailer\n%%EOF\n');
    const ORIGINAL = Buffer.from('%PDF-1.7\n8 0 obj << >> endobj\ntrailer\n%%EOF\n');
    expect(
      error(
        await s.secretary.post('/albo/notices', {
          kind: 'ranking',
          subject: 'Graduatoria interna',
          originalSha256: sha256(ORIGINAL),
        }),
      ),
    ).toEqual([400, 'original_needs_redacted']);
    const id = await created(
      s.secretary.post('/albo/notices', {
        kind: 'ranking',
        subject: 'Graduatoria interna dei docenti',
        documentSha256: sha256(REDACTED),
        originalSha256: sha256(ORIGINAL),
      }),
    );
    const upload = (kind: string, body: Buffer) =>
      s.secretary.postBytes(
        `/attachments?ownerKind=${kind}&ownerId=${id}&filename=graduatoria.pdf`,
        body,
      );
    expect(error(await upload('public_notice_original', REDACTED))).toEqual([
      422,
      'not_the_declared_original',
    ]);
    const published = (await upload('public_notice', REDACTED)).json().id;
    const original = (await upload('public_notice_original', ORIGINAL)).json().id;
    // The public gets the redacted file; the original is not public, whatever the id.
    const pub = await anonymous(`/public/schools/${code}/files/${published}`);
    expect(sha256(pub.rawPayload)).toBe(sha256(REDACTED));
    expect((await anonymous(`/public/schools/${code}/files/${original}`)).statusCode).toBe(404);
    // The office reads both.
    const notice = (await s.secretary.get(`/albo/notices/${id}`)).json();
    expect(notice).toMatchObject({
      documentAttachmentId: published,
      originalAttachmentId: original,
    });
    const off = await s.secretary.get(`/attachments/${original}/content`);
    expect(sha256(off.rawPayload)).toBe(sha256(ORIGINAL));
    expect(error(await s.teacher.client.get(`/attachments/${original}/content`))[0]).toBe(403);
  });

  // TEST-1: who must be refused.
  it('keeps the office side of the albo and of transparency away from the teachers', async () => {
    expect(error(await s.teacher.client.get(`/albo/notices/${ids.decree}`))).toEqual([
      403,
      'albo_access_required',
    ]);
    expect(
      error(
        await s.teacher.client.post('/transparency/sections', {
          slug: 'sezione-del-docente',
          title: 'Sezione del docente',
        }),
      ),
    ).toEqual([403, 'albo_cancel_required']);
  });
});
