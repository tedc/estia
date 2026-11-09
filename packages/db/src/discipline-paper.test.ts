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
  disciplinaryAppeals,
  disciplinaryMeasureDeliveries,
  disciplinaryMeasures,
  disciplinaryMeasureViews,
  notePaperAcknowledgements,
  notes,
  noteViews,
  schools,
} from './schema';
import { withTenant } from './tenant';

/**
 * Measures and notes between paper and register (HYB-8): notices taken in the register are
 * written once and never changed; receipts and «visti» on paper are cancelled, never deleted,
 * one standing per act; each school sees only its own.
 */
describe.skipIf(!HAS_TEST_DATABASE)('discipline between paper and register', () => {
  let dbs: TestDatabases;
  let a: SeededSchool;
  let b: SeededSchool;
  const run = (work: Parameters<typeof withTenant>[2], school = () => a) =>
    databaseErrorOf(withTenant(dbs.app.db, school().school.id, work));
  const measureOf = async (school: SeededSchool) => {
    const id = newId('disciplinaryMeasure');
    await dbs.owner.insert(disciplinaryMeasures).values({
      id,
      schoolId: school.school.id,
      studentId: school.student.id,
      body: 'class_council',
      kind: 'warning',
      decidedOn: '2026-10-20',
      description: 'Uso del telefono durante la verifica.',
      recordedBy: school.teacher.id,
    });
    return id;
  };
  const noteOf = async (school: SeededSchool) => {
    const id = newId('note');
    await dbs.owner.insert(notes).values({
      id,
      schoolId: school.school.id,
      classGroupId: school.classGroup.id,
      kind: 'disciplinary',
      date: '2026-10-20',
      text: 'Disturba la lezione',
      authorId: school.teacher.id,
    });
    return id;
  };
  const delivery = (school: SeededSchool, measureId: string) => ({
    id: newId('disciplinaryMeasureDelivery'),
    schoolId: school.school.id,
    measureId,
    deliveredOn: '2026-10-22',
    signerName: 'Mamma di prova',
    recordedBy: school.teacher.id,
  });

  beforeAll(async () => {
    dbs = connectTestDatabases();
    a = await seedSchool(dbs.owner, 'Istituto A');
    b = await seedSchool(dbs.owner, 'Istituto B');
  });

  afterAll(async () => {
    await dbs?.close();
  });

  it('writes a notice in the register once, never changed or deleted', async () => {
    const measureId = await measureOf(a);
    const view = { schoolId: a.school.id, measureId, userId: a.teacher.id };
    expect(await run((tx) => tx.insert(disciplinaryMeasureViews).values(view))).toBe('no error');
    expect(await run((tx) => tx.insert(disciplinaryMeasureViews).values(view))).toMatch(
      /duplicate key/,
    );
    expect(
      await run((tx) =>
        tx
          .update(disciplinaryMeasureViews)
          .set({ createdAt: new Date() })
          .where(eq(disciplinaryMeasureViews.measureId, measureId)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .delete(disciplinaryMeasureViews)
          .where(eq(disciplinaryMeasureViews.measureId, measureId)),
      ),
    ).toMatch(/permission denied/);
    const seen = await withTenant(dbs.app.db, b.school.id, (tx) =>
      tx.select().from(disciplinaryMeasureViews),
    );
    expect(seen).toEqual([]);
  });

  it('keeps one standing receipt per measure, cancelled and never deleted', async () => {
    const measureId = await measureOf(a);
    const first = delivery(a, measureId);
    expect(await run((tx) => tx.insert(disciplinaryMeasureDeliveries).values(first))).toBe(
      'no error',
    );
    expect(
      await run((tx) => tx.insert(disciplinaryMeasureDeliveries).values(delivery(a, measureId))),
    ).toMatch(/disciplinary_measure_deliveries_standing_unique/);
    expect(
      await run((tx) =>
        tx
          .update(disciplinaryMeasureDeliveries)
          .set({ deliveredOn: '2026-10-23' })
          .where(eq(disciplinaryMeasureDeliveries.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) =>
        tx
          .update(disciplinaryMeasureDeliveries)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(disciplinaryMeasureDeliveries.id, first.id)),
      ),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .update(disciplinaryMeasureDeliveries)
          .set({ cancelledAt: null, cancelledBy: null, cancellationReason: null })
          .where(eq(disciplinaryMeasureDeliveries.id, first.id)),
      ),
    ).not.toBe('no error');
    expect(
      await run((tx) =>
        tx
          .delete(disciplinaryMeasureDeliveries)
          .where(eq(disciplinaryMeasureDeliveries.id, first.id)),
      ),
    ).toMatch(/permission denied/);
    expect(
      await run((tx) => tx.insert(disciplinaryMeasureDeliveries).values(delivery(a, measureId))),
    ).toBe('no error');
    expect(
      await run((tx) =>
        tx
          .insert(disciplinaryMeasureDeliveries)
          .values({ ...delivery(a, measureId), signerName: ' ' }),
      ),
    ).toMatch(/disciplinary_measure_deliveries_signer_check|standing_unique/);
  });

  it("refuses a receipt or a notice on another school's measure", async () => {
    const other = await measureOf(b);
    expect(
      await run((tx) => tx.insert(disciplinaryMeasureDeliveries).values(delivery(a, other))),
    ).toMatch(/disciplinary_measure_deliveries_measure_fk/);
    expect(
      await run((tx) =>
        tx
          .insert(disciplinaryMeasureViews)
          .values({ schoolId: a.school.id, measureId: other, userId: a.teacher.id }),
      ),
    ).toMatch(/disciplinary_measure_views_measure_fk/);
  });

  it('takes an appeal on paper only with who signed it', async () => {
    const measureId = await measureOf(a);
    const appeal = {
      id: newId('disciplinaryAppeal'),
      schoolId: a.school.id,
      measureId,
      filedOn: '2026-10-25',
      filedBy: a.teacher.id,
      grounds: 'Ricorso consegnato a mano.',
      via: 'paper',
    };
    expect(await run((tx) => tx.insert(disciplinaryAppeals).values(appeal))).toMatch(
      /disciplinary_appeals_via_check/,
    );
    expect(
      await run((tx) =>
        tx.insert(disciplinaryAppeals).values({ ...appeal, signerName: 'Papà di prova' }),
      ),
    ).toBe('no error');
  });

  it('keeps the «visto» of a note: once in the register, one standing on the diary', async () => {
    const noteId = await noteOf(a);
    const view = { schoolId: a.school.id, noteId, studentId: a.student.id, userId: a.teacher.id };
    expect(await run((tx) => tx.insert(noteViews).values(view))).toBe('no error');
    expect(await run((tx) => tx.delete(noteViews).where(eq(noteViews.noteId, noteId)))).toMatch(
      /permission denied/,
    );
    const paper = () => ({
      id: newId('notePaperAcknowledgement'),
      schoolId: a.school.id,
      noteId,
      studentId: a.student.id,
      recordedBy: a.teacher.id,
    });
    const first = paper();
    expect(await run((tx) => tx.insert(notePaperAcknowledgements).values(first))).toBe('no error');
    expect(await run((tx) => tx.insert(notePaperAcknowledgements).values(paper()))).toMatch(
      /note_paper_acknowledgements_standing_unique/,
    );
    expect(
      await run((tx) =>
        tx
          .update(notePaperAcknowledgements)
          .set({ cancelledAt: new Date(), cancelledBy: a.teacher.id, cancellationReason: 'errore' })
          .where(eq(notePaperAcknowledgements.id, first.id)),
      ),
    ).toBe('no error');
    expect(await run((tx) => tx.insert(notePaperAcknowledgements).values(paper()))).toBe(
      'no error',
    );
    const other = await noteOf(b);
    expect(
      await run((tx) => tx.insert(notePaperAcknowledgements).values({ ...paper(), noteId: other })),
    ).toMatch(/note_paper_acknowledgements_note_fk/);
  });

  it('lets the presidenza choose paper, register or both', async () => {
    expect(
      await run((tx) =>
        tx
          .update(schools)
          .set({
            disciplineMeasureNotice: 'paper',
            disciplineAppeal: 'register',
            noteAcknowledgement: 'both',
            noteAcknowledgementScope: 'all',
          })
          .where(eq(schools.id, a.school.id)),
      ),
    ).toBe('no error');
  });
});
