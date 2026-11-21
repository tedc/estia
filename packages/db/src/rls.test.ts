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
  auditLog,
  documentTemplates,
  documentTemplateVersions,
  gradeJudgements,
  schoolLevelRules,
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
