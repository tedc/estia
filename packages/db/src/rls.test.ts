import { newId } from '@registro/domain';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  connectTestDatabases,
  databaseErrorOf,
  HAS_TEST_DATABASE,
  type SeededSchool,
  seedSchool,
  type TestDatabases,
} from '../test/database';
import { asDrawerOwner } from './drawer-owner';
import {
  accessLog,
  attachments,
  auditLog,
  authRateLimits,
  authSessions,
  authSignInFailures,
  authTwoFactors,
  deliveryCampaigns,
  deliveryPaperRecords,
  documentTemplates,
  documentTemplateVersions,
  documentVersions,
  drawerItems,
  drawerVersions,
  gradeJudgements,
  memberships,
  schoolDocuments,
  schoolLevelRules,
  schools,
  textbookCapMotivations,
  users,
} from './schema';
import { type TenantTransaction, withTenant } from './tenant';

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

// SEC-15: an annulled act stays annulled. The motivated deliberations of the textbook caps had
// the grant to update the cancellation columns but no guard; every such table now has it.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: cancellations are guarded', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('refuses removing or rewriting the cancellation of a textbook cap motivation', async () => {
    const id = newId('textbookCapMotivation');
    const inA = (work: Parameters<typeof withTenant>[2]) =>
      databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
    expect(
      await inA((tx) =>
        tx.insert(textbookCapMotivations).values({
          id,
          schoolId: a.school.id,
          schoolYearId: a.year.id,
          level: 2,
          motivation: 'Testo nuovo per le seconde.',
          reference: 'Delibera n. 7 del 15/05/2027',
          recordedBy: a.teacher.id,
        }),
      ),
    ).toBe('no error');
    const update = (set: Partial<typeof textbookCapMotivations.$inferInsert>) =>
      inA((tx) =>
        tx.update(textbookCapMotivations).set(set).where(eq(textbookCapMotivations.id, id)),
      );
    expect(await update({ cancelledAt: new Date(), cancelledBy: a.teacher.id })).toMatch(
      /requires author and reason/,
    );
    expect(
      await update({
        cancelledAt: new Date(),
        cancelledBy: a.teacher.id,
        cancellationReason: 'Errore',
      }),
    ).toBe('no error');
    expect(
      await update({ cancelledAt: null, cancelledBy: null, cancellationReason: null }),
    ).toMatch(/already cancelled/);
    expect(await update({ cancellationReason: 'Altro motivo' })).toMatch(/already cancelled/);
  });

  it('has the guard on every table whose cancellation the application may update', async () => {
    const result = await dbs.owner.execute<{ table_name: string }>(sql`
      select distinct p.table_name from information_schema.column_privileges p
      where p.table_schema = 'public' and p.grantee = 'registro_app'
        and p.column_name = 'cancelled_at' and p.privilege_type = 'UPDATE'
        and not exists (
          select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid
          join pg_proc f on f.oid = t.tgfoid
          where c.relname = p.table_name and not t.tgisinternal
            and f.proname = 'registro_guard_cancellation')
      order by 1`);
    expect(result.rows.map((r) => r.table_name)).toEqual([]);
  });
});

// SEC-11: the sign-in events are written by sign-in only, never changed, and a school reads only
// those of its own people.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: access log', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const event = (userId: string | null) => ({
    id: newId('accessEvent'),
    userId,
    event: userId ? 'sign_in' : 'sign_in_failed',
    method: 'password',
    emailHash: 'hash-di-prova',
    ipAddress: '192.0.2.1',
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('is written by sign-in and only added', async () => {
    expect(
      await databaseErrorOf(
        dbs.auth.db
          .insert(accessLog)
          .values([event(a.teacher.id), event(b.teacher.id), event(null)]),
      ),
    ).toBe('no error');
    expect(await databaseErrorOf(dbs.auth.db.update(accessLog).set({ event: 'x' }))).toMatch(
      /permission denied/,
    );
    expect(await databaseErrorOf(dbs.auth.db.delete(accessLog))).toMatch(/permission denied/);
    expect(await databaseErrorOf(dbs.auth.db.select().from(accessLog))).toMatch(
      /permission denied/,
    );
  });

  it('shows a school only the events of its people, and never changes them', async () => {
    const inA = await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(accessLog));
    expect(new Set(inA.map((r) => r.userId))).toEqual(new Set([a.teacher.id]));
    expect(await dbs.app.db.select().from(accessLog)).toEqual([]);
    const inAschool = (work: Parameters<typeof withTenant>[2]) =>
      databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
    expect(await inAschool((tx) => tx.insert(accessLog).values(event(a.teacher.id)))).toMatch(
      /permission denied/,
    );
    expect(await inAschool((tx) => tx.update(accessLog).set({ event: 'x' }))).toMatch(
      /permission denied/,
    );
    expect(await inAschool((tx) => tx.delete(accessLog))).toMatch(/permission denied/);
  });

  it('shows a school the events of a person only while they belonged to it', async () => {
    // A substitute who left school A on 30/06 and works in school B since 01/09: A sees the
    // sign-ins of the months with A, never those of the year in B (nor before arriving).
    const substitute = { id: newId('user'), email: `supplente-${newId('user')}@example.test` };
    await dbs.owner.insert(users).values({ ...substitute, displayName: 'Supplente Prova' });
    await dbs.owner.insert(memberships).values([
      {
        id: newId('membership'),
        schoolId: a.school.id,
        userId: substitute.id,
        role: 'teacher',
        startsOn: '2026-09-01',
        endsOn: '2027-06-30',
      },
      {
        id: newId('membership'),
        schoolId: b.school.id,
        userId: substitute.id,
        role: 'teacher',
        startsOn: '2027-09-01',
      },
    ]);
    const at = (iso: string) => ({ ...event(substitute.id), occurredAt: new Date(iso) });
    const before = at('2026-08-31T21:00:00Z'); // 31/08 at 23:00 in Rome
    const during = at('2027-06-30T21:30:00Z'); // 30/06 at 23:30 in Rome: still in A
    const after = at('2027-06-30T22:30:00Z'); // 01/07 at 00:30 in Rome
    const inB = at('2027-10-05T07:00:00Z');
    await dbs.owner.insert(accessLog).values([before, during, after, inB]);
    const seen = (schoolId: typeof a.school.id) =>
      withTenant(dbs.app.db, schoolId, (tx) =>
        tx.select({ id: accessLog.id }).from(accessLog).where(eq(accessLog.userId, substitute.id)),
      ).then((rows) => rows.map((r) => r.id));
    expect(await seen(a.school.id)).toEqual([during.id]);
    expect(await seen(b.school.id)).toEqual([inB.id]);
  });

  it('shows an invited account only from its acceptance (SEC-8)', async () => {
    const invited = { id: newId('user'), email: `invitato-${newId('user')}@example.test` };
    await dbs.owner.insert(users).values({ ...invited, displayName: 'Invitato Prova' });
    const membershipId = newId('membership');
    await dbs.owner.insert(memberships).values({
      id: membershipId,
      schoolId: a.school.id,
      userId: invited.id,
      role: 'teacher',
      invitedAt: new Date('2027-01-10T08:00:00Z'),
    });
    const at = (iso: string) => ({ ...event(invited.id), occurredAt: new Date(iso) });
    const waiting = at('2027-01-11T08:00:00Z');
    const accepted = at('2027-01-13T08:00:00Z');
    await dbs.owner.insert(accessLog).values([waiting, accepted]);
    const seen = () =>
      withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.select({ id: accessLog.id }).from(accessLog).where(eq(accessLog.userId, invited.id)),
      ).then((rows) => rows.map((r) => r.id));
    expect(await seen()).toEqual([]);
    await dbs.owner
      .update(memberships)
      .set({ acceptedAt: new Date('2027-01-12T08:00:00Z') })
      .where(eq(memberships.id, membershipId));
    expect(await seen()).toEqual([accepted.id]);
  });
});

// SEC-3, SEC-4, SEC-5 and SEC-8 together: the sign-in tables are out of reach of the application,
// and an invitation not yet accepted gives the inviting school no power over the account.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: sign-in data and invitations', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('gives the application no access to second factors, limits and failures', async () => {
    for (const table of [authTwoFactors, authRateLimits, authSignInFailures]) {
      expect(
        await databaseErrorOf(withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(table))),
      ).toMatch(/permission denied/);
    }
    for (const table of [authTwoFactors, authRateLimits, authSignInFailures])
      expect(await databaseErrorOf(dbs.auth.db.select().from(table))).toBe('no error');
  });

  it('closes no session and changes no name of an account only invited', async () => {
    const invited = { id: newId('user'), email: `invitata-${newId('user')}@example.test` };
    await dbs.owner.insert(users).values({ ...invited, displayName: 'Nome suo' });
    const membershipId = newId('membership');
    await dbs.owner.insert(memberships).values({
      id: membershipId,
      schoolId: a.school.id,
      userId: invited.id,
      role: 'teacher',
      invitedAt: new Date(),
    });
    const sessionId = newId('authSession');
    await dbs.owner.insert(authSessions).values({
      id: sessionId,
      userId: invited.id,
      token: `${sessionId}-token`,
      expiresAt: new Date(Date.now() + 3600_000),
      signInMethod: 'password',
    });
    const revoke = () =>
      withTenant(dbs.app.db, a.school.id, (tx) =>
        tx.execute<{ closed: number }>(
          sql`select registro_revoke_member_sessions(${invited.id}) as closed`,
        ),
      ).then((r) => Number(r.rows[0]?.closed));
    const rename = () =>
      withTenant(dbs.app.db, a.school.id, (tx) =>
        tx
          .update(users)
          .set({ displayName: 'Nome scelto dalla scuola' })
          .where(eq(users.id, invited.id))
          .returning({ id: users.id }),
      );
    expect(await revoke()).toBe(0);
    expect(await rename()).toEqual([]);
    const [still] = await dbs.owner.select().from(users).where(eq(users.id, invited.id));
    expect(still?.displayName).toBe('Nome suo');

    // Accepted, the person is a member: the presidenza may close the sessions, the office the name.
    await dbs.owner
      .update(memberships)
      .set({ acceptedAt: new Date() })
      .where(eq(memberships.id, membershipId));
    expect(await rename()).toEqual([{ id: invited.id }]);
    expect(await revoke()).toBe(1);
  });

  it('closes no session of a person whose role here has ended', async () => {
    const former = { id: newId('user'), email: `uscita-${newId('user')}@example.test` };
    await dbs.owner.insert(users).values({ ...former, displayName: 'Ex docente' });
    await dbs.owner.insert(memberships).values({
      id: newId('membership'),
      schoolId: a.school.id,
      userId: former.id,
      role: 'teacher',
      endsOn: '2020-06-30',
    });
    const sessionId = newId('authSession');
    await dbs.owner.insert(authSessions).values({
      id: sessionId,
      userId: former.id,
      token: `${sessionId}-token`,
      expiresAt: new Date(Date.now() + 3600_000),
      signInMethod: 'password',
    });
    const result = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.execute<{ closed: number }>(
        sql`select registro_revoke_member_sessions(${former.id}) as closed`,
      ),
    );
    expect(Number(result.rows[0]?.closed)).toBe(0);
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

// ORD-3: what a school changes of the rules of a level is its own; one row per level, values
// updated by the presidenza, never deleted, and the level of a row never moves.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: school level rules', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const rowId = newId('schoolLevelRules');
  const inA = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("hides a school's level rules from another and refuses writing for another", async () => {
    expect(
      await inA((tx) =>
        tx.insert(schoolLevelRules).values({
          id: rowId,
          schoolId: a.school.id,
          schoolLevel: 'primaria',
          studentsPerCompanion: 10,
          updatedBy: a.teacher.id,
        }),
      ),
    ).toBe('no error');
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(schoolLevelRules),
    );
    expect(seenByB).toEqual([]);
    expect(await dbs.app.db.select().from(schoolLevelRules)).toEqual([]);
    expect(
      await inA((tx) =>
        tx.insert(schoolLevelRules).values({
          id: newId('schoolLevelRules'),
          schoolId: b.school.id,
          schoolLevel: 'primaria',
        }),
      ),
    ).toMatch(/row-level security/);
    // B's update reaches no row of A.
    await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.update(schoolLevelRules).set({ studentsPerCompanion: 99 }),
    );
    const [row] = await withTenant(dbs.app.db, a.school.id, (tx) =>
      tx.select().from(schoolLevelRules),
    );
    expect(row?.studentsPerCompanion).toBe(10);
  });

  it('keeps one row per level, changes only the values and never deletes', async () => {
    expect(
      await inA((tx) =>
        tx.insert(schoolLevelRules).values({
          id: newId('schoolLevelRules'),
          schoolId: a.school.id,
          schoolLevel: 'primaria',
        }),
      ),
    ).toMatch(/school_level_rules_level_unique/);
    expect(
      await inA((tx) =>
        tx
          .update(schoolLevelRules)
          .set({ studentsPerCompanion: 12, judgementScale: ['Ottimo', 'Buono'] })
          .where(eq(schoolLevelRules.id, rowId)),
      ),
    ).toBe('no error');
    expect(
      await inA((tx) =>
        tx
          .update(schoolLevelRules)
          .set({ schoolLevel: 'infanzia' })
          .where(eq(schoolLevelRules.id, rowId)),
      ),
    ).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(schoolLevelRules))).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx
          .update(schoolLevelRules)
          .set({ judgementScale: ['Solo uno'] })
          .where(eq(schoolLevelRules.id, rowId)),
      ),
    ).toMatch(/school_level_rules_values_check/);
  });
});

// ORD-8: the judgements of everyday tests are acts of the register like grades: invisible to
// another school, only cancelled once with a reason, never rewritten nor deleted.
describe.skipIf(!HAS_TEST_DATABASE)('row-level security: grade judgements', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const judgementId = newId('gradeJudgement');
  const inA = (work: Parameters<typeof withTenant>[2]) =>
    databaseErrorOf(withTenant(dbs.app.db, a.school.id, work));
  const row = (over: Partial<typeof gradeJudgements.$inferInsert> = {}) => ({
    id: newId('gradeJudgement'),
    schoolId: a.school.id,
    studentId: a.student.id,
    subjectId: a.subject.id,
    teacherId: a.teacher.id,
    date: '2026-10-12',
    kind: 'oral' as const,
    judgement: 'Distinto',
    rank: 2,
    scaleSize: 6,
    ...over,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it("hides a school's judgements from another and refuses writing for another", async () => {
    expect(await inA((tx) => tx.insert(gradeJudgements).values(row({ id: judgementId })))).toBe(
      'no error',
    );
    const seenByB = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(gradeJudgements),
    );
    expect(seenByB).toEqual([]);
    expect(await dbs.app.db.select().from(gradeJudgements)).toEqual([]);
    expect(
      await inA((tx) => tx.insert(gradeJudgements).values(row({ schoolId: b.school.id }))),
    ).toMatch(/row-level security|violates foreign key/);
    // A student of B cannot get a judgement in A.
    expect(
      await inA((tx) => tx.insert(gradeJudgements).values(row({ studentId: b.student.id }))),
    ).toMatch(/grade_judgements_student_fk/);
  });

  it('keeps the judgement: no rewrite, no delete, cancelled once with a reason', async () => {
    expect(
      await inA((tx) =>
        tx
          .update(gradeJudgements)
          .set({ judgement: 'Ottimo', rank: 1 })
          .where(eq(gradeJudgements.id, judgementId)),
      ),
    ).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(gradeJudgements))).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx
          .update(gradeJudgements)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id })
          .where(eq(gradeJudgements.id, judgementId)),
      ),
    ).toMatch(/requires author and reason/);
    const cancel = () =>
      inA((tx) =>
        tx
          .update(gradeJudgements)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Studente sbagliato',
          })
          .where(eq(gradeJudgements.id, judgementId)),
      );
    expect(await cancel()).toBe('no error');
    expect(await cancel()).toMatch(/already cancelled/);
  });

  it('refuses a rank outside the scale', async () => {
    expect(await inA((tx) => tx.insert(gradeJudgements).values(row({ rank: 7 })))).toMatch(
      /grade_judgements_rank_check/,
    );
    expect(
      await inA((tx) => tx.insert(gradeJudgements).values(row({ rank: 1, scaleSize: 1 }))),
    ).toMatch(/grade_judgements_rank_check/);
  });

  it('lets the school store the daily scale of a level, within its check', async () => {
    const write = (values: Partial<typeof schoolLevelRules.$inferInsert>) =>
      inA((tx) =>
        tx.insert(schoolLevelRules).values({
          id: newId('schoolLevelRules'),
          schoolId: a.school.id,
          schoolLevel: 'secondaria_primo_grado',
          ...values,
        }),
      );
    expect(await write({ dailyEvaluation: 'none' })).toMatch(/school_level_rules_daily_check/);
    expect(await write({ familyDailyJudgements: 'some' })).toMatch(
      /school_level_rules_daily_check/,
    );
    expect(await write({ dailyEvaluation: 'judgements', familyDailyJudgements: 'none' })).toBe(
      'no error',
    );
    expect(
      await inA((tx) =>
        tx
          .update(schoolLevelRules)
          .set({ dailyJudgementScale: ['Sì', 'No'], familyDailyJudgements: 'all' })
          .where(eq(schoolLevelRules.schoolLevel, 'secondaria_primo_grado')),
      ),
    ).toBe('no error');
  });
});

// TOOL-48: the teacher's drawer. Another school sees nothing, a colleague of the same school sees
// nothing either (restrictive policy on `app.user_id`); versions only added, items never deleted.
describe.skipIf(!HAS_TEST_DATABASE)("row-level security: the teacher's drawer", () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const colleague = {
    id: newId('user'),
    email: `${newId('user')}@example.test`,
    displayName: 'Collega',
  };
  const itemId = newId('drawerItem');
  const content = { format: 'registro-tool', tool: 'assessment', version: 3, data: {} };
  const version = (n: number, by = '') => ({
    id: newId('drawerVersion'),
    schoolId: a.school.id,
    itemId,
    version: n,
    content,
    contentVersion: 3,
    sha256: 'a'.repeat(64),
    sizeBytes: 60,
    createdBy: by || a.teacher.id,
  });
  const asOwner = <T>(userId: string, work: (tx: TenantTransaction) => Promise<T>) =>
    withTenant(dbs.app.db, a.school.id, async (tx) => {
      await asDrawerOwner(tx, userId);
      return work(tx);
    });
  const inA = (work: (tx: TenantTransaction) => Promise<unknown>) =>
    databaseErrorOf(asOwner(a.teacher.id, work));

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
    await dbs.owner.insert(users).values(colleague);
    await dbs.owner.insert(memberships).values({
      id: newId('membership'),
      schoolId: a.school.id,
      userId: colleague.id,
      role: 'teacher',
    });
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('lets the owner write an item and its first version', async () => {
    expect(
      await inA((tx) =>
        tx.insert(drawerItems).values({
          id: itemId,
          schoolId: a.school.id,
          ownerId: a.teacher.id,
          genre: 'test_paper',
          title: 'Frazioni',
          classGroupId: a.classGroup.id,
        }),
      ),
    ).toBe('no error');
    expect(await inA((tx) => tx.insert(drawerVersions).values(version(1)))).toBe('no error');
    expect(await asOwner(a.teacher.id, (tx) => tx.select().from(drawerVersions))).toHaveLength(1);
  });

  it('hides the drawer from a colleague, from another school and without an owner', async () => {
    expect(await asOwner(colleague.id, (tx) => tx.select().from(drawerItems))).toEqual([]);
    expect(await asOwner(colleague.id, (tx) => tx.select().from(drawerVersions))).toEqual([]);
    expect(
      await withTenant(dbs.app.db, a.school.id, (tx) => tx.select().from(drawerItems)),
    ).toEqual([]);
    expect(
      await withTenant(dbs.app.db, b.school.id, async (tx) => {
        await asDrawerOwner(tx, a.teacher.id);
        return tx.select().from(drawerItems);
      }),
    ).toEqual([]);
  });

  it("refuses writing in a colleague's drawer", async () => {
    expect(
      await databaseErrorOf(
        asOwner(colleague.id, (tx) =>
          tx.insert(drawerItems).values({
            id: newId('drawerItem'),
            schoolId: a.school.id,
            ownerId: a.teacher.id,
            genre: 'note',
            title: 'Appunti',
          }),
        ),
      ),
    ).toMatch(/row-level security/);
    expect(
      await databaseErrorOf(
        asOwner(colleague.id, (tx) => tx.insert(drawerVersions).values(version(2, colleague.id))),
      ),
    ).toMatch(/row-level security/);
  });

  // LEZ-6: a presentation is an item like the others, with the same walls.
  it('keeps a presentation (lesson_deck) to its teacher, with versions only added', async () => {
    const deckId = newId('drawerItem');
    const deckVersion = (n: number) => ({
      ...version(n),
      id: newId('drawerVersion'),
      itemId: deckId,
      content: { format: 1, title: 'Il Gotico', slides: [{ id: 'g1', title: 'Saint-Denis' }] },
      contentVersion: 1,
    });
    expect(
      await inA((tx) =>
        tx.insert(drawerItems).values({
          id: deckId,
          schoolId: a.school.id,
          ownerId: a.teacher.id,
          genre: 'lesson_deck',
          title: 'Il Gotico',
        }),
      ),
    ).toBe('no error');
    expect(await inA((tx) => tx.insert(drawerVersions).values(deckVersion(1)))).toBe('no error');
    expect(
      await asOwner(colleague.id, (tx) =>
        tx.select().from(drawerItems).where(eq(drawerItems.id, deckId)),
      ),
    ).toEqual([]);
    expect(
      await asOwner(colleague.id, (tx) =>
        tx.select().from(drawerVersions).where(eq(drawerVersions.itemId, deckId)),
      ),
    ).toEqual([]);
    expect(
      await withTenant(dbs.app.db, b.school.id, async (tx) => {
        await asDrawerOwner(tx, a.teacher.id);
        return tx.select().from(drawerVersions).where(eq(drawerVersions.itemId, deckId));
      }),
    ).toEqual([]);
    expect(
      await inA((tx) =>
        tx.update(drawerVersions).set({ content: {} }).where(eq(drawerVersions.itemId, deckId)),
      ),
    ).toMatch(/permission denied/);
    expect(await inA((tx) => tx.insert(drawerVersions).values(deckVersion(1)))).toMatch(
      /drawer_versions_unique/,
    );
  });

  it('keeps versions append-only and the item undeletable', async () => {
    expect(await inA((tx) => tx.insert(drawerVersions).values(version(1)))).toMatch(
      /drawer_versions_unique/,
    );
    expect(
      await inA((tx) =>
        tx.update(drawerVersions).set({ content: {} }).where(eq(drawerVersions.itemId, itemId)),
      ),
    ).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(drawerVersions))).toMatch(/permission denied/);
    expect(await inA((tx) => tx.delete(drawerItems))).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx.update(drawerItems).set({ ownerId: colleague.id }).where(eq(drawerItems.id, itemId)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await inA((tx) =>
        tx.update(drawerItems).set({ folder: 'Seconde' }).where(eq(drawerItems.id, itemId)),
      ),
    ).toBe('no error');
  });

  it('withdraws an item once, with a reason, and then it takes no version nor description', async () => {
    const withdraw = () =>
      inA((tx) =>
        tx
          .update(drawerItems)
          .set({
            cancelledAt: new Date(),
            cancelledBy: a.teacher.id,
            cancellationReason: 'Prova superata dal programma nuovo',
          })
          .where(eq(drawerItems.id, itemId)),
      );
    expect(await withdraw()).toBe('no error');
    expect(await withdraw()).toMatch(/already cancelled/);
    expect(await inA((tx) => tx.insert(drawerVersions).values(version(2)))).toMatch(
      /drawer item withdrawn/,
    );
    expect(
      await inA((tx) =>
        tx.update(drawerItems).set({ title: 'Altro' }).where(eq(drawerItems.id, itemId)),
      ),
    ).toMatch(/drawer item withdrawn/);
    // Still readable by its owner among the withdrawn ones.
    const [row] = await asOwner(a.teacher.id, (tx) =>
      tx.select().from(drawerItems).where(eq(drawerItems.id, itemId)),
    );
    expect(row?.cancellationReason).toBe('Prova superata dal programma nuovo');
  });
});
