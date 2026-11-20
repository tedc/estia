import { auditLog } from '@registro/db';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_TEST_DATABASE, type Harness, startHarness } from '../../test/harness';
import { created, error, type SchoolFixture, setUpSchool } from '../../test/school';

type ClassRow = { id: string; schoolLevel: string; level: number | null; name: string };

/** Every school level in one register: classes, plessi and the uniqueness of the names (ORD-2). */
describe.skipIf(!HAS_TEST_DATABASE)('school levels of classes and plessi (ORD-2)', () => {
  let h: Harness;
  let s: SchoolFixture;

  beforeAll(async () => {
    h = await startHarness();
    s = await setUpSchool(h);
  });

  afterAll(async () => {
    await h?.close();
  });

  const classes = async (): Promise<ClassRow[]> =>
    (await s.secretary.get(`/classes?schoolYearId=${s.yearId}`)).json();
  const newClass = (body: Record<string, unknown>) =>
    s.secretary.post('/classes', { schoolYearId: s.yearId, ...body });

  it('keeps a school of the superiori as it was: no level to send', async () => {
    const id = await created(newClass({ level: 3, section: 'C' }));
    const all = await classes();
    expect(all.find((c) => c.id === id)).toMatchObject({
      schoolLevel: 'secondaria_secondo_grado',
      level: 3,
      name: '3ª C',
    });
    expect(all.every((c) => c.schoolLevel === 'secondaria_secondo_grado')).toBe(true);
  });

  it('takes the level of a new class from its plesso', async () => {
    const campusId = await created(
      s.secretary.post('/campuses', { name: 'Plesso Collodi', schoolLevel: 'primaria' }),
    );
    const campuses = (await s.secretary.get('/campuses')).json();
    expect(campuses).toContainEqual(
      expect.objectContaining({ id: campusId, schoolLevel: 'primaria' }),
    );
    const id = await created(newClass({ level: 1, section: 'A', campusId }));
    expect((await classes()).find((c) => c.id === id)).toMatchObject({
      schoolLevel: 'primaria',
      name: '1ª A',
    });
  });

  it('wants the level when the school has more than one and the plesso does not say it', async () => {
    expect(error(await newClass({ level: 2, section: 'A' }))).toEqual([
      400,
      'school_level_required',
    ]);
  });

  it('lets two «1 A» of different levels live in the same year, never two of the same', async () => {
    await created(newClass({ schoolLevel: 'secondaria_primo_grado', level: 1, section: 'A' }));
    await created(newClass({ schoolLevel: 'secondaria_secondo_grado', level: 1, section: 'A' }));
    const ones = (await classes()).filter((c) => c.name === '1ª A');
    expect(ones.map((c) => c.schoolLevel).sort()).toEqual([
      'primaria',
      'secondaria_primo_grado',
      'secondaria_secondo_grado',
    ]);
    expect(error(await newClass({ schoolLevel: 'primaria', level: 1, section: 'A' }))).toEqual([
      409,
      'already_exists',
    ]);
  });

  it('checks the year of course against the level; the infanzia has none', async () => {
    expect(
      error(await newClass({ schoolLevel: 'secondaria_primo_grado', level: 4, section: 'B' })),
    ).toEqual([422, 'class_year_invalid']);
    expect(error(await newClass({ schoolLevel: 'infanzia', level: 1, section: 'B' }))).toEqual([
      422,
      'class_year_invalid',
    ]);
    expect(error(await newClass({ schoolLevel: 'primaria', section: 'B' }))).toEqual([
      422,
      'class_year_invalid',
    ]);
    const id = await created(newClass({ schoolLevel: 'infanzia', section: 'Girasoli' }));
    expect((await classes()).find((c) => c.id === id)).toMatchObject({
      schoolLevel: 'infanzia',
      level: null,
      name: 'Sezione Girasoli',
    });
    expect(error(await newClass({ schoolLevel: 'infanzia', section: 'Girasoli' }))).toEqual([
      409,
      'already_exists',
    ]);
  });

  it('lets the office change the level of a class, with the values before in the log', async () => {
    const id = await created(
      newClass({ schoolLevel: 'secondaria_secondo_grado', level: 2, section: 'M' }),
    );
    const path = `/classes/${id}/school-level`;
    expect(error(await s.teacher.client.post(path, { schoolLevel: 'primaria', level: 2 }))).toEqual(
      [403, 'role_required'],
    );
    expect(
      error(await s.secretary.post(path, { schoolLevel: 'secondaria_primo_grado', level: 5 })),
    ).toEqual([422, 'class_year_invalid']);
    await created(s.secretary.post(path, { schoolLevel: 'secondaria_primo_grado', level: 2 }));
    expect((await classes()).find((c) => c.id === id)).toMatchObject({
      schoolLevel: 'secondaria_primo_grado',
      level: 2,
    });
    const [entry] = await h.owner.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.schoolId, s.schoolId), eq(auditLog.action, 'class.set_school_level')));
    expect(entry?.details).toMatchObject({
      from: { schoolLevel: 'secondaria_secondo_grado', level: 2 },
      to: { schoolLevel: 'secondaria_primo_grado', level: 2 },
    });
  });

  it('lets the office take the level away from a plesso; its classes keep theirs', async () => {
    const campusId = await created(
      s.secretary.post('/campuses', { name: 'Plesso Rodari', schoolLevel: 'infanzia' }),
    );
    const id = await created(newClass({ section: 'Delfini', campusId }));
    await created(s.secretary.post(`/campuses/${campusId}/school-level`, { schoolLevel: null }));
    const campuses = (await s.secretary.get('/campuses')).json();
    expect(campuses).toContainEqual(expect.objectContaining({ id: campusId, schoolLevel: null }));
    expect((await classes()).find((c) => c.id === id)?.schoolLevel).toBe('infanzia');
  });
});
