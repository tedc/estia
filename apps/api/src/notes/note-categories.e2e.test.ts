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

const DAY = '2026-10-20';

/** The school's categories of note (CONF-5): nothing about them is fixed by the register. */
describe.skipIf(!HAS_TEST_DATABASE)('categories of note, end to end', () => {
  let h: Harness;
  let s: SchoolFixture;
  let principal: { userId: string; client: Client };
  const ids: Record<string, string> = {};
  const note = (body: Record<string, unknown>) =>
    s.teacher.client.post('/notes', {
      classGroupId: s.classId,
      date: DAY,
      text: 'Ha dimenticato il materiale di laboratorio',
      studentIds: [s.studentId],
      ...body,
    });
  const risk = async () =>
    (await s.teacher.client.get(`/classes/${s.classId}/statistics/risk`)).json().students as {
      studentId: string;
      signals: string[];
    }[];

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
    principal = await addMember(s, 'principal', 'Dirigente');
    // One note that counts is enough for the signal, so the effect of the category shows.
    await created(
      principal.client.post('/school/risk-settings', {
        absenceShare: 0.25,
        gradeDrop: 1.5,
        disciplinaryNotes: 1,
        insufficientSubjects: 3,
      }),
    );
  });

  afterAll(async () => {
    await h?.close();
  });

  it('starts with none, and suggests the two kinds only when the presidenza asks', async () => {
    expect((await s.teacher.client.get('/note-categories')).json()).toEqual([]);
    expect(error(await s.teacher.client.post('/note-categories/suggested', {}))).toEqual([
      403,
      'role_required',
    ]);
    await created(principal.client.post('/note-categories/suggested', {}));
    await created(principal.client.post('/note-categories/suggested', {}));
    const list = (await s.teacher.client.get('/note-categories')).json();
    expect(
      list.map((c: { label: string; baseKind: string; countsForRisk: boolean }) => [
        c.label,
        c.baseKind,
        c.countsForRisk,
      ]),
    ).toEqual([
      ['Disciplinare', 'disciplinary', true],
      ['Didattica', 'didactic', false],
    ]);
  });

  it('gives a note the kind of its category and lets the school decide what counts', async () => {
    ids.material = await created(
      principal.client.post('/note-categories', {
        label: 'Materiale mancante',
        baseKind: 'didactic',
        countsForRisk: false,
        visibleToFamily: false,
      }),
    );
    expect(error(await note({ categoryId: ids.material, kind: 'disciplinary' }))).toEqual([
      422,
      'note_kind_mismatch',
    ]);
    expect(error(await note({}))).toEqual([400, 'validation_failed']);
    ids.note = await created(note({ categoryId: ids.material }));
    const [written] = (await s.teacher.client.get(`/classes/${s.classId}/notes`)).json();
    expect(written).toMatchObject({
      kind: 'didactic',
      category: { id: ids.material, label: 'Materiale mancante' },
      countsAsDisciplinary: false,
      visibleToFamily: false,
    });
    expect((await risk()).find((r) => r.studentId === s.studentId)?.signals ?? []).not.toContain(
      'notes',
    );

    // The school now counts missing materials as disciplinary: the same note becomes a signal.
    await created(
      principal.client.post(`/note-categories/${ids.material}`, {
        label: 'Materiale mancante',
        countsForRisk: true,
        visibleToFamily: false,
      }),
    );
    expect((await risk()).find((r) => r.studentId === s.studentId)?.signals).toContain('notes');
    const [again] = (await s.teacher.client.get(`/classes/${s.classId}/notes`)).json();
    expect(again.countsAsDisciplinary).toBe(true);
  });

  it('lets a disciplinary measure cite only notes that count as disciplinary', async () => {
    const measure = (noteIds: string[]) =>
      s.secretary.post('/disciplinary-measures', {
        studentId: s.studentId,
        body: 'class_council',
        kind: 'warning',
        decidedOn: '2026-10-21',
        description: 'Richiamo scritto per il materiale dimenticato più volte.',
        noteIds,
      });
    const merit = await created(
      principal.client.post('/note-categories', {
        label: 'Nota di merito',
        baseKind: 'didactic',
        countsForRisk: false,
      }),
    );
    const praise = await created(note({ categoryId: merit, text: 'Ha aiutato un compagno' }));
    expect(error(await measure([praise]))).toEqual([400, 'note_not_linkable']);
    await created(measure([ids.note as string]));
  });

  it('archives a category: no new notes with it, the old ones keep it', async () => {
    await created(principal.client.post(`/note-categories/${ids.material}/archive`, {}));
    expect(
      error(await principal.client.post(`/note-categories/${ids.material}/archive`, {})),
    ).toEqual([422, 'already_archived']);
    expect(error(await note({ categoryId: ids.material }))).toEqual([
      422,
      'note_category_not_found',
    ]);
    const notes = (await s.teacher.client.get(`/classes/${s.classId}/notes`)).json();
    expect(notes.find((n: { id: string }) => n.id === ids.note).category.label).toBe(
      'Materiale mancante',
    );
    const list = (await principal.client.get('/note-categories')).json();
    const active = list.filter((c: { archived: boolean }) => !c.archived);
    expect(error(await principal.client.post('/note-categories/order', { ids: [] }))).toEqual([
      422,
      'order_incomplete',
    ]);
    await created(
      principal.client.post('/note-categories/order', {
        ids: active.map((c: { id: string }) => c.id).reverse(),
      }),
    );
    // Old clients that send only the kind still work.
    await created(note({ kind: 'disciplinary' }));
  });

  it('records every change in the audit log', async () => {
    const rows = await h.owner.db
      .select({ action: auditLog.action })
      .from(auditLog)
      .where(eq(auditLog.schoolId, s.schoolId));
    const actions = new Set(rows.map((r) => r.action));
    for (const action of [
      'note_category.create_suggested',
      'note_category.create',
      'note_category.update',
      'note_category.archive',
      'note_category.order',
    ])
      expect(actions).toContain(action);
  });
});
