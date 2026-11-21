import { auditLog } from '@registro/db';
import { eq } from 'drizzle-orm';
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

const plan = {
  sections: [
    {
      key: 'piano',
      title: 'Piano di lavoro',
      fields: [
        { key: 'classe', label: 'Classe', type: 'text', source: 'class.name' },
        { key: 'obiettivi', label: 'Obiettivi', type: 'long_text', required: true },
      ],
    },
  ],
};

/** Delivery campaigns (DOC-4): campaign, handing in, lateness, paper, cancellation. */
describe.skipIf(!HAS_TEST_DATABASE)('delivery campaigns, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let other: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const dashboard = async (query = '') =>
    (await s.secretary.get(`/delivery-campaigns/${ids.campaign}${query}`)).json();

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    other = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    ids.teaching = (await s.secretary.get(`/teachings?classGroupId=${s.classId}`)).json()[0].id;
    ids.otherTeaching = await created(
      s.secretary.post('/teachings', {
        schoolYearId: s.yearId,
        teacherId: s.otherTeacher.userId,
        classGroupId: s.otherClassId,
        subjectId: s.otherSubjectId,
      }),
    );
    ids.template = await created(
      s.secretary.post('/document-templates', {
        name: 'Piano di lavoro annuale',
        scope: 'teaching',
        definition: plan,
        settings: { channel: 'both', deadline: { kind: 'yearly', month: 10, day: 31 } },
      }),
    );
    ids.classTemplate = await created(
      s.secretary.post('/document-templates', {
        name: 'Programmazione coordinata',
        scope: 'class',
        definition: plan,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('creates a campaign with the deadline the template proposes, for the office only', async () => {
    const body = {
      templateId: ids.template,
      title: 'Piani di lavoro 2026/27',
      audience: 'teaching_teachers',
    };
    expect(error(await s.teacher.client.post('/delivery-campaigns', body))).toEqual([
      403,
      'role_required',
    ]);
    expect(
      error(await s.secretary.post('/delivery-campaigns', { ...body, audience: 'people' })),
    ).toEqual([400, 'campaign_invalid']);
    expect(
      error(
        await s.secretary.post('/delivery-campaigns', {
          templateId: ids.classTemplate,
          title: 'Senza scadenza',
          audience: 'class_coordinators',
        }),
      ),
    ).toEqual([400, 'deadline_required']);
    expect(
      error(
        await s.secretary.post('/delivery-campaigns', {
          ...body,
          classGroupIds: [other.classId],
        }),
      ),
    ).toEqual([404, 'class_not_found']);
    ids.campaign = await created(s.secretary.post('/delivery-campaigns', body));
    const { campaign, rows } = await dashboard();
    expect(campaign).toMatchObject({
      deadline: '2026-10-31',
      proposedDeadline: '2026-10-31',
      status: 'open',
      channel: 'both',
      templateName: 'Piano di lavoro annuale',
      cancellation: null,
    });
    expect(rows.map((r: { objectId: string }) => r.objectId).sort()).toEqual(
      [ids.teaching, ids.otherTeaching].sort(),
    );
  });

  it('shows who is late, and filters by class', async () => {
    const { campaign, rows } = await dashboard(`?classGroupId=${s.classId}`);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      teachingId: ids.teaching,
      className: '4ª B',
      personId: s.teacher.userId,
      personName: 'Prof. Rossi',
      subjectName: 'Storia dell’arte',
      documentId: null,
      // The deadline (31 October) is before today in the test calendar.
      state: expect.stringMatching(/overdue|pending/),
    });
    expect(campaign.counts.total).toBe(1);
    const mine = (await s.teacher.client.get('/delivery-campaigns/mine')).json();
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ campaignId: ids.campaign, teachingId: ids.teaching });
    expect((await s.parent.client.get('/delivery-campaigns/mine')).json()).toEqual([]);
    const student = await addMember(s, 'student', 'Studente Verdi');
    expect((await student.client.get('/delivery-campaigns/mine')).json()).toEqual([]);
  });

  it('counts the document handed in with «Consegna», then sent back', async () => {
    // A new deadline, far ahead: the document handed in today is on time.
    expect(
      error(
        await s.secretary.post(`/delivery-campaigns/${ids.campaign}/deadline`, {
          deadline: '2027-02-30',
        }),
      ),
    ).toEqual([400, 'deadline_invalid']);
    await created(
      s.secretary.post(`/delivery-campaigns/${ids.campaign}/deadline`, { deadline: '2027-08-31' }),
    );
    ids.doc = await created(
      s.teacher.client.post('/documents', {
        kind: 'custom',
        templateId: ids.template,
        objectId: ids.teaching,
        values: { obiettivi: 'Leggere un’opera.' },
      }),
    );
    let row = (await dashboard(`?classGroupId=${s.classId}`)).rows[0];
    expect(row).toMatchObject({ documentId: ids.doc, documentStatus: 'draft', state: 'pending' });
    await created(s.teacher.client.post(`/documents/${ids.doc}/submit`, {}));
    row = (await dashboard(`?classGroupId=${s.classId}`)).rows[0];
    expect(row).toMatchObject({ state: 'delivered', channel: 'register' });
    // It reached the students' office inside the register: the office reads it.
    expect((await s.secretary.get(`/documents/${ids.doc}`)).statusCode).toBe(200);

    await created(
      principal.client.post(`/documents/${ids.doc}/return`, { reason: 'Mancano le verifiche.' }),
    );
    row = (await dashboard(`?classGroupId=${s.classId}`)).rows[0];
    expect(row).toMatchObject({ state: 'returned', returnReason: 'Mancano le verifiche.' });

    // Handed in again after a deadline moved back: late.
    await created(
      s.secretary.post(`/delivery-campaigns/${ids.campaign}/deadline`, { deadline: '2026-10-31' }),
    );
    await created(s.teacher.client.post(`/documents/${ids.doc}/submit`, {}));
    row = (await dashboard(`?classGroupId=${s.classId}`)).rows[0];
    expect(row.state).toBe('delivered_late');
  });

  it('records a paper delivery, which counts, and cancels it with a reason', async () => {
    const url = `/delivery-campaigns/${ids.campaign}/paper-deliveries`;
    expect(
      error(await s.secretary.post(url, { objectId: other.classId, deliveredOn: '2026-10-30' })),
    ).toEqual([404, 'delivery_not_expected']);
    expect(
      error(
        await s.secretary.post(url, { objectId: ids.otherTeaching, deliveredOn: '2099-01-01' }),
      ),
    ).toEqual([400, 'delivered_on_future']);
    // Before the school year of the campaign (1 September 2026): not a delivery of this campaign.
    expect(
      error(
        await s.secretary.post(url, { objectId: ids.otherTeaching, deliveredOn: '2026-08-31' }),
      ),
    ).toEqual([400, 'delivered_on_before_year']);
    await created(
      s.secretary.post(url, { objectId: ids.otherTeaching, deliveredOn: '2026-10-30' }),
    );
    expect(
      error(
        await s.secretary.post(url, { objectId: ids.otherTeaching, deliveredOn: '2026-10-30' }),
      ),
    ).toEqual([422, 'already_marked']);
    const row = (await dashboard(`?classGroupId=${s.otherClassId}`)).rows[0];
    expect(row).toMatchObject({
      state: 'delivered',
      channel: 'paper',
      deliveredOn: '2026-10-30',
      paper: { deliveredOn: '2026-10-30' },
    });
    await created(
      s.secretary.post(`${url}/cancel`, {
        objectId: ids.otherTeaching,
        reason: 'Foglio sbagliato',
      }),
    );
    expect((await dashboard(`?classGroupId=${s.otherClassId}`)).rows[0].state).toBe('overdue');
  });

  it('exports the dashboard as CSV and shows the documents in waiting in the office day', async () => {
    const csv = await s.secretary.get(`/delivery-campaigns/${ids.campaign}/export`);
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body).toContain('Classe;Plesso;Ordine;Materia;Chi consegna;Stato');
    expect(csv.body).toContain('Prof. Rossi;Consegnato in ritardo');
    expect(csv.body).toContain('Prof. Bianchi;In ritardo');
    const today = (await s.secretary.get('/office/today')).json();
    expect(today.awaitedDocuments).toEqual([
      {
        campaignId: ids.campaign,
        title: 'Piani di lavoro 2026/27',
        deadline: '2026-10-31',
        awaited: 1,
        overdue: 1,
        returned: 0,
      },
    ]);
  });

  it('cancels a campaign with a reason: it stays, and changes no more', async () => {
    const second = await created(
      s.secretary.post('/delivery-campaigns', {
        templateId: ids.classTemplate,
        title: 'Programmazioni coordinate',
        audience: 'class_coordinators',
        classGroupIds: [s.classId],
        deadline: '2026-11-30',
      }),
    );
    expect(error(await s.secretary.post(`/delivery-campaigns/${second}/cancel`, {}))).toEqual([
      400,
      'validation_failed',
    ]);
    await created(
      s.secretary.post(`/delivery-campaigns/${second}/cancel`, { reason: 'Creata per errore' }),
    );
    const { campaign } = (await s.secretary.get(`/delivery-campaigns/${second}`)).json();
    expect(campaign.status).toBe('cancelled');
    expect(campaign.cancellation).toMatchObject({ reason: 'Creata per errore' });
    expect(
      error(
        await s.secretary.post(`/delivery-campaigns/${second}/deadline`, {
          deadline: '2026-12-15',
        }),
      ),
    ).toEqual([422, 'campaign_cancelled']);
    expect(error(await s.secretary.post(`/delivery-campaigns/${second}/close`, {}))).toEqual([
      422,
      'campaign_cancelled',
    ]);
    const list = (await s.secretary.get('/delivery-campaigns')).json();
    expect(list.map((c: { id: string }) => c.id)).toContain(second);
    const audit = await h.owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(eq(auditLog.targetId, second));
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(['delivery_campaign.create', 'delivery_campaign.cancel']),
    );
  });

  it('closes a campaign, and another school sees nothing', async () => {
    await created(s.secretary.post(`/delivery-campaigns/${ids.campaign}/close`, {}));
    expect(
      error(
        await s.secretary.post(`/delivery-campaigns/${ids.campaign}/paper-deliveries`, {
          objectId: ids.otherTeaching,
          deliveredOn: '2026-10-30',
        }),
      ),
    ).toEqual([422, 'campaign_closed']);
    expect((await s.teacher.client.get('/delivery-campaigns/mine')).json()).toEqual([]);
    expect((await other.secretary.get('/delivery-campaigns')).json()).toEqual([]);
    expect(error(await other.secretary.get(`/delivery-campaigns/${ids.campaign}`))).toEqual([
      404,
      'delivery_campaign_not_found',
    ]);
  });
});
