import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { error, type SchoolFixture, setUpSchool } from '../../test/school';

// TASK TT-3: togli lo skip e fallo passare
/**
 * The timetable exported by a timetabling program, as CSV (`Classe;Giorno;Ora;Materia;Durata`),
 * goes through the same imports as students and teachers (`kind: 'timetable'`, added at the end of
 * IMPORT_KINDS): a preview with the wrong rows listed, then all or nothing. Each row becomes a
 * timetable entry of the existing teaching post of that class and subject, from `validFrom`.
 */
describe.skipIf(!HAS_TEST_DATABASE)('timetable import (TT-3)', () => {
  let h: Harness;
  let s: SchoolFixture;
  const header = 'Classe;Giorno;Ora;Materia;Durata';
  const good = `${header}\n4B;lunedì;1;Storia dell’arte;60\n4B;martedì;2;Storia dell’arte;55\n`;
  // Line 3: no such subject in 4B; line 4: day and hour not valid; line 5: 9C does not exist.
  const bad = `${good}4B;mercoledì;3;Chimica;60\n4B;domenica;13;Storia dell’arte;60\n9C;lunedì;1;Storia dell’arte;60\n`;
  const body = (csv: string) => ({
    kind: 'timetable',
    csv,
    schoolYearId: s.yearId,
    validFrom: '2026-09-14',
  });

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  it.skip('previews the file with the wrong rows listed', async () => {
    const preview = (await s.secretary.post('/imports/preview', body(bad))).json();
    expect(preview).toMatchObject({ rows: 5, valid: 2, missingColumns: [] });
    expect(preview.errors.map((e: { line: number }) => e.line)).toEqual([4, 5, 6]);
    expect(
      (await s.secretary.post('/imports/preview', body('Classe;Giorno\n4B;lunedì\n'))).json(),
    ).toMatchObject({ missingColumns: ['Ora', 'Materia'] });
  });

  it.skip('applies all or nothing, and only for the administration', async () => {
    expect(error(await s.secretary.post('/imports', body(bad)))).toEqual([
      422,
      'import_has_errors',
    ]);
    expect(error(await s.teacher.client.post('/imports', body(good)))).toEqual([
      403,
      'role_required',
    ]);
    expect((await s.secretary.post('/imports', body(good))).json()).toEqual({
      kind: 'timetable',
      created: 2,
      skipped: 0,
    });
    const timetable = (
      await s.teacher.client.get(`/classes/${s.classId}/timetable?on=2026-10-19`)
    ).json();
    expect(
      timetable.entries.map((e: { weekday: number; slot: number }) => [e.weekday, e.slot]),
    ).toEqual([
      [1, 1],
      [2, 2],
    ]);
    expect(timetable.weeklyMinutes).toBe(115);
    // The same file again: nothing doubled.
    expect((await s.secretary.post('/imports', body(good))).json()).toMatchObject({
      created: 0,
      skipped: 2,
    });
  });
});
