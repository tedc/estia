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
import {
  accessLog,
  auditLog,
  authRateLimits,
  authSessions,
  authSignInFailures,
  authTwoFactors,
  documentTemplates,
  documentTemplateVersions,
  memberships,
  schools,
  textbookCapMotivations,
  users,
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
