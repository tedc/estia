import { newId } from '@registro/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import {
  attachments,
  auditLog,
  deliveryCampaigns,
  deliveryPaperRecords,
  documentTemplates,
  documentTemplateVersions,
  documentVersions,
  schoolDocuments,
  schools,
} from './schema';
import { withTenant } from './tenant';

const SCHOOL_A = newId('school');
const SCHOOL_B = newId('school');

// Needs `docker compose up -d`. Without the variables the suite is skipped, loudly.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: schools and audit', () => {
  let dbs: TestDatabases;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    await dbs.owner.insert(schools).values([
      { id: SCHOOL_A, name: 'Istituto A', ministryCode: `TEST${SCHOOL_A.slice(-8)}` },
      { id: SCHOOL_B, name: 'Istituto B', ministryCode: `TEST${SCHOOL_B.slice(-8)}` },
    ]);
    await dbs.owner.insert(auditLog).values([
      { id: newId('audit'), schoolId: SCHOOL_A, actorKind: 'system', action: 'seed' },
      { id: newId('audit'), schoolId: SCHOOL_B, actorKind: 'system', action: 'seed' },
    ]);
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('shows only the current school', async () => {
    const rows = await withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.select().from(auditLog));
    expect(rows.map((r) => r.schoolId)).toEqual([SCHOOL_A]);
    const visibleSchools = await withTenant(dbs.app.db, SCHOOL_A, (tx) =>
      tx.select().from(schools),
    );
    expect(visibleSchools.map((s) => s.id)).toEqual([SCHOOL_A]);
  });

  it('shows nothing outside withTenant', async () => {
    expect(await dbs.app.db.select().from(auditLog)).toEqual([]);
  });

  it("refuses writing another school's rows", async () => {
    const reason = await databaseErrorOf(
      withTenant(dbs.app.db, SCHOOL_A, (tx) =>
        tx.insert(auditLog).values({
          id: newId('audit'),
          schoolId: SCHOOL_B,
          actorKind: 'human',
          action: 'grade.create',
        }),
      ),
    );
    expect(reason).toMatch(/row-level security/);
  });

  it('keeps the audit log append-only', async () => {
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.update(auditLog).set({ action: 'tampered' })),
      ),
    ).toMatch(/permission denied/);
    expect(
      await databaseErrorOf(withTenant(dbs.app.db, SCHOOL_A, (tx) => tx.delete(auditLog))),
    ).toMatch(/permission denied/);
  });
});

// DOC-1: the templates of one school are invisible to another; versions are only added and a
// template is retired with a reason, never deleted.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: document templates', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const templateId = newId('documentTemplate');
  const definition = {
    sections: [
      {
        key: 'main',
        title: 'Relazione',
        fields: [{ key: 'text', label: 'Testo', type: 'long_text', required: true }],
      },
    ],
  };
  const version = () => ({
    id: newId('documentTemplateVersion'),
    schoolId: a.school.id,
    templateId,
    version: 1,
    definition,
    filledBy: ['teaching_teacher'],
    recipients: [{ kind: 'office', office: 'students_office' }],
    createdBy: a.teacher.id,
  });
  const inA = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await dbs.owner.insert(documentTemplates).values({
      id: templateId,
      schoolId: a.school.id,
      name: 'Piano di lavoro',
      scope: 'teaching',
      createdBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("hides a school's templates from another and refuses cross-school versions", async () => {
    expect(await inA((tx) => tx.insert(documentTemplateVersions).values(version()))).toBe(
      'no error',
    );
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(documentTemplates),
    );
    expect(seenByB).toEqual([]);
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx.insert(documentTemplateVersions).values({
            ...version(),
            schoolId: b.school.id,
            version: 2,
            createdBy: b.teacher.id,
          }),
        ),
      ),
    ).toMatch(/document_template_versions_template_fk/);
  });

  it('keeps versions append-only and the template undeletable', async () => {
    expect(await inA((tx) => tx.insert(documentTemplateVersions).values(version()))).toMatch(
      /document_template_versions_unique/,
    );
    expect(
      await inA((tx) =>
        tx
          .update(documentTemplateVersions)
          .set({ definition: {} })
          .where(eq(documentTemplateVersions.templateId, templateId)),
      ),
    ).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(documentTemplateVersions))).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(documentTemplates))).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx
          .update(documentTemplates)
          .set({ name: 'Altro' })
          .where(eq(documentTemplates.id, templateId)),
      ),
    ).toMatch(/permission denied/);
  });

  it('retires a template once, with a reason, and then takes no new version', async () => {
    const retire = () =>
      inA((tx) =>
        tx
          .update(documentTemplates)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Sostituito dal modello nuovo',
          })
          .where(eq(documentTemplates.id, templateId)),
      );
    expect(
      await inA((tx) =>
        tx
          .update(documentTemplates)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id })
          .where(eq(documentTemplates.id, templateId)),
      ),
    ).toMatch(/requires author and reason/);
    expect(await retire()).toBe('no error');
    expect(await retire()).toMatch(/already cancelled/);
    expect(
      await inA((tx) => tx.insert(documentTemplateVersions).values({ ...version(), version: 3 })),
    ).toMatch(/document template retired/);
  });
});

// DOC-3: a document filled from a template stays in its school, points at a version of its own
// template with the template's scope and the object of that scope, is one per template, object
// and year, is cancelled once with a reason and then takes nothing more; approved, it is final.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: documents filled from a template', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const templateId = newId('documentTemplate');
  const versionId = newId('documentTemplateVersion');
  const inA = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const doc = (over: Partial<typeof schoolDocuments.$inferInsert> = {}) => ({
    id: newId('schoolDocument'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    kind: 'custom' as const,
    templateId,
    templateVersionId: versionId,
    scope: 'class' as const,
    classGroupId: a.classGroup.id,
    createdBy: a.teacher.id,
    ...over,
  });
  const version = (documentId: string, n: number) => ({
    id: newId('documentVersion'),
    schoolId: a.school.id,
    documentId,
    version: n,
    body: `Relazione ${n}`,
    values: { profilo: `Testo ${n}` },
    createdBy: a.teacher.id,
  });
  const cancel = (id: string, reason: string | null = 'Consegnato per errore') =>
    inA((tx) =>
      tx
        .update(schoolDocuments)
        .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: reason })
        .where(eq(schoolDocuments.id, id)),
    );

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await dbs.owner.insert(documentTemplates).values({
      id: templateId,
      schoolId: a.school.id,
      name: 'Relazione del coordinatore',
      scope: 'class',
      createdBy: a.teacher.id,
    });
    await dbs.owner.insert(documentTemplateVersions).values({
      id: versionId,
      schoolId: a.school.id,
      templateId,
      version: 1,
      definition: { sections: [] },
      filledBy: ['class_coordinator'],
      recipients: [{ kind: 'office', office: 'students_office' }],
      createdBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('keeps the document in its school, with the scope and the object of its template', async () => {
    const first = doc();
    expect(await inA((tx) => tx.insert(schoolDocuments).values(first))).toBe('no error');
    expect(await inA((tx) => tx.insert(documentVersions).values(version(first.id, 1)))).toBe(
      'no error',
    );
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(schoolDocuments),
    );
    expect(seenByB).toEqual([]);
    // Another school cannot point at this school's template.
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx.insert(schoolDocuments).values(
            doc({
              schoolId: b.school.id,
              schoolYearId: b.year.id,
              classGroupId: b.classGroup.id,
              createdBy: b.teacher.id,
            }),
          ),
        ),
      ),
    ).toMatch(/school_documents_template_fk/);
    // The scope is the template's, and the object is the one of the scope.
    expect(
      await inA((tx) =>
        tx.insert(schoolDocuments).values(doc({ scope: 'school', classGroupId: null })),
      ),
    ).toMatch(/school_documents_template_fk/);
    expect(
      await inA((tx) => tx.insert(schoolDocuments).values(doc({ classGroupId: null }))),
    ).toMatch(/school_documents_template_check/);
    expect(
      await inA((tx) => tx.insert(schoolDocuments).values(doc({ templateVersionId: null }))),
    ).toMatch(/school_documents_template_check/);
    expect(
      await inA((tx) =>
        tx
          .insert(schoolDocuments)
          .values(doc({ kind: 'may_15_document', templateId: null, templateVersionId: null })),
      ),
    ).toMatch(/school_documents_template_check/);
    // One per template, object and year.
    expect(await inA((tx) => tx.insert(schoolDocuments).values(doc()))).toMatch(
      /school_documents_template_unique/,
    );
    expect(await inA((tx) => tx.delete(schoolDocuments))).toMatch(/permission denied/);
  });

  it('cancels once with a reason, then takes no version and no change; a new one may be made', async () => {
    const [first] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(schoolDocuments).where(eq(schoolDocuments.templateId, templateId)),
    );
    const id = first?.id as string;
    expect(await cancel(id, null)).toMatch(/school_documents_cancelled_check|requires author/);
    expect(await cancel(id)).toBe('no error');
    expect(await cancel(id)).toMatch(/already cancelled|document cancelled/);
    expect(await inA((tx) => tx.insert(documentVersions).values(version(id, 2)))).toMatch(
      /document cancelled/,
    );
    expect(
      await inA((tx) =>
        tx.update(schoolDocuments).set({ status: 'submitted' }).where(eq(schoolDocuments.id, id)),
      ),
    ).toMatch(/document cancelled/);
    // Nor a new file: the same rule as the API, for any client of the database.
    expect(
      await inA((tx) =>
        tx.insert(attachments).values({
          id: newId('attachment'),
          schoolId: a.school.id,
          ownerKind: 'school_document',
          ownerId: id,
          filename: 'relazione.pdf',
          contentType: 'application/pdf',
          sizeBytes: 10,
          sha256: 'a'.repeat(64),
          storageKey: `doc3/${id.toLowerCase()}`,
          uploadedBy: a.teacher.id,
        }),
      ),
    ).toMatch(/document cancelled/);
    expect(await inA((tx) => tx.insert(schoolDocuments).values(doc()))).toBe('no error');
  });

  it('never cancels an approved document, and refuses a document of a retired template', async () => {
    const live = (
      await withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.select().from(schoolDocuments).where(eq(schoolDocuments.templateId, templateId)),
      )
    ).find((d) => d.cancelledAt === null);
    expect(live).toBeDefined();
    const id = live?.id as string;
    await inA((tx) =>
      tx
        .update(schoolDocuments)
        .set({ status: 'approved', approvedAt: new Date(), approvedBy: a.teacher.id })
        .where(eq(schoolDocuments.id, id)),
    );
    expect(await cancel(id)).toMatch(/document approved/);
    await dbs.owner
      .update(documentTemplates)
      .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'Vecchio' })
      .where(eq(documentTemplates.id, templateId));
    expect(await inA((tx) => tx.insert(schoolDocuments).values(doc()))).toMatch(
      /document template retired/,
    );
  });
});

// DOC-4: a delivery campaign stays in its school, on a template of its school; it changes only
// its deadline while open, is closed or cancelled once and then is final; a paper delivery is one
// standing per object, only to an open campaign, cancelled with a reason and never deleted.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: delivery campaigns', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const templateId = newId('documentTemplate');
  const inA = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const campaign = (over: Partial<typeof deliveryCampaigns.$inferInsert> = {}) => ({
    id: newId('deliveryCampaign'),
    schoolId: a.school.id,
    schoolYearId: a.year.id,
    templateId,
    title: 'Piani di lavoro',
    audience: 'teaching_teachers' as const,
    deadline: '2026-10-31',
    createdBy: a.teacher.id,
    ...over,
  });
  const paper = (
    campaignId: string,
    over: Partial<typeof deliveryPaperRecords.$inferInsert> = {},
  ) => ({
    id: newId('deliveryPaperRecord'),
    schoolId: a.school.id,
    campaignId,
    objectId: newId('teaching'),
    deliveredOn: '2026-10-30',
    recordedBy: a.teacher.id,
    ...over,
  });
  const set = (id: string, values: Partial<typeof deliveryCampaigns.$inferInsert>) =>
    inA((tx) => tx.update(deliveryCampaigns).set(values).where(eq(deliveryCampaigns.id, id)));
  const cancelled = { cancelledAt: new Date(), cancellationReason: 'Errore' };

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await dbs.owner.insert(documentTemplates).values({
      id: templateId,
      schoolId: a.school.id,
      name: 'Piano di lavoro',
      scope: 'teaching',
      createdBy: a.teacher.id,
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("hides a school's campaigns from another and refuses a template of another school", async () => {
    const own = campaign();
    expect(await inA((tx) => tx.insert(deliveryCampaigns).values(own))).toBe('no error');
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(deliveryCampaigns),
    );
    expect(seenByB).toEqual([]);
    expect(
      await databaseErrorOf(
        withTenant(dbs.app.db, b.school.id, (tx) =>
          tx
            .insert(deliveryCampaigns)
            .values(campaign({ schoolId: b.school.id, schoolYearId: b.year.id })),
        ),
      ),
    ).toMatch(/foreign key|violates/);
    expect(
      await inA((tx) => tx.insert(deliveryCampaigns).values(campaign({ title: '  ' }))),
    ).toMatch(/delivery_campaigns_title_check/);
  });

  it('changes the deadline while open, never the template, never deletes', async () => {
    const c = campaign();
    await inA((tx) => tx.insert(deliveryCampaigns).values(c));
    expect(await set(c.id, { deadline: '2026-11-15' })).toBe('no error');
    expect(await set(c.id, { title: 'Altro' })).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(deliveryCampaigns))).toMatch(/permission denied/);
    expect(await set(c.id, { closedAt: new Date(), closedBy: a.teacher.id })).toBe('no error');
    expect(await set(c.id, { deadline: '2026-12-01' })).toMatch(/delivery campaign closed/);
    expect(await set(c.id, { closedAt: null, closedBy: null })).toMatch(/delivery campaign closed/);
    expect(await set(c.id, { ...cancelled, cancelledBy: a.teacher.id })).toMatch(
      /delivery campaign closed|delivery_campaigns_final_check/,
    );
  });

  it('cancels once with a reason, then takes nothing more', async () => {
    const c = campaign();
    await inA((tx) => tx.insert(deliveryCampaigns).values(c));
    expect(
      await set(c.id, {
        cancelledAt: new Date(),
        cancelledBy: a.teacher.id,
        cancellationReason: null,
      }),
    ).toMatch(/cancellation requires author and reason/);
    const standing = paper(c.id);
    expect(await inA((tx) => tx.insert(deliveryPaperRecords).values(standing))).toBe('no error');
    expect(await set(c.id, { ...cancelled, cancelledBy: a.teacher.id })).toBe('no error');
    expect(await set(c.id, { deadline: '2026-12-01' })).toMatch(/delivery campaign closed/);
    expect(await inA((tx) => tx.insert(deliveryPaperRecords).values(paper(c.id)))).toMatch(
      /delivery campaign closed/,
    );
    // Its paper deliveries stay as they were: none is cancelled after the campaign.
    expect(
      await inA((tx) =>
        tx
          .update(deliveryPaperRecords)
          .set({ ...cancelled, cancelledBy: a.teacher.id })
          .where(eq(deliveryPaperRecords.id, standing.id)),
      ),
    ).toMatch(/delivery campaign closed/);
  });

  it('keeps one standing paper delivery per object, cancelled and never deleted', async () => {
    const c = campaign();
    await inA((tx) => tx.insert(deliveryCampaigns).values(c));
    const first = paper(c.id);
    expect(await inA((tx) => tx.insert(deliveryPaperRecords).values(first))).toBe('no error');
    expect(
      await inA((tx) =>
        tx.insert(deliveryPaperRecords).values(paper(c.id, { objectId: first.objectId })),
      ),
    ).toMatch(/delivery_paper_records_standing_unique/);
    expect(await inA((tx) => tx.delete(deliveryPaperRecords))).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx
          .update(deliveryPaperRecords)
          .set({ deliveredOn: '2026-10-01' })
          .where(eq(deliveryPaperRecords.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx
          .update(deliveryPaperRecords)
          .set({ ...cancelled, cancelledBy: a.teacher.id })
          .where(eq(deliveryPaperRecords.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await inA((tx) =>
        tx.insert(deliveryPaperRecords).values(paper(c.id, { objectId: first.objectId })),
      ),
    ).toBe('no error');
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(deliveryPaperRecords),
    );
    expect(seenByB).toEqual([]);
  });
});
